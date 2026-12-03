// Интеграционные тесты ядра записи на настоящем Postgres (отдельная база alexander_med_test).
// Нужен запущенный Docker с базой (pnpm db:up) и DATABASE_URL в .env.local; без них тесты пропускаются.
import { execFileSync } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';

const base = process.env.DATABASE_URL;
const local = Boolean(base && /localhost|127\.0\.0\.1/.test(base));
const testUrl = base?.replace(/\/[^/]+$/, '/alexander_med_test');

describe.skipIf(!local)('запись к врачу в базе', () => {
  let booking: typeof import('../src/server/booking');
  let db: typeof import('../src/server/db');
  let time: typeof import('../src/core/time');
  let doctorId = 0;
  let procedureId = 0;
  let day = '';

  beforeAll(async () => {
    const admin = new pg.Client({ connectionString: base!.replace(/\/[^/]+$/, '/postgres') });
    await admin.connect();
    await admin.query('DROP DATABASE IF EXISTS alexander_med_test WITH (FORCE)');
    await admin.query('CREATE DATABASE alexander_med_test');
    await admin.end();
    execFileSync('node', ['--import', 'tsx', 'scripts/migrate.ts'], { env: { ...process.env, DATABASE_URL: testUrl } });

    process.env.DATABASE_URL = testUrl;
    db = await import('../src/server/db');
    booking = await import('../src/server/booking');
    time = await import('../src/core/time');

    const d = await db.one<{ id: number }>("INSERT INTO doctors (slug, full_name, specialty, session_minutes) VALUES ('t', 'Тест Врач', 'Терапевт', 60) RETURNING id");
    doctorId = d!.id;
    const p = await db.one<{ id: number }>("INSERT INTO procedures (slug, name, direction, price_uzs) VALUES ('t', 'Приём', 'Общее', 100000) RETURNING id");
    procedureId = p!.id;
    await db.q('INSERT INTO doctor_procedures (doctor_id, procedure_id) VALUES ($1, $2)', [doctorId, procedureId]);
    for (let wd = 1; wd <= 7; wd++) {
      await db.q("INSERT INTO schedules (doctor_id, weekday, start_time, end_time, break_start, break_end) VALUES ($1, $2, '09:00', '18:00', '13:00', '14:00')", [doctorId, wd]);
    }
    day = time.addDays(time.todayKey(), 2);
  }, 30_000);

  afterAll(async () => {
    await db?.pool().end();
  });

  const patient = (i: number) => ({ fullName: `Пациент ${i}`, phone: `+99890${String(1000000 + i)}` });

  it('из 20 одновременных записей на одно время проходит ровно одна', async () => {
    const results = await Promise.allSettled(
      Array.from({ length: 20 }, (_, i) =>
        booking.createAppointment({ doctorId, procedureId, dateKey: day, startMinutes: 10 * 60, patient: patient(i), source: 'bot' }),
      ),
    );
    const ok = results.filter((r) => r.status === 'fulfilled');
    const taken = results.filter((r) => r.status === 'rejected' && r.reason instanceof booking.SlotTakenError);
    expect(ok).toHaveLength(1);
    expect(taken).toHaveLength(19);
  });

  it('после записи на 10:00 следующее свободное окно — 11:00', async () => {
    const free = await booking.freeSlotsFor(doctorId, day);
    const starts = free.map((s) => s.start / 60);
    expect(starts.slice(0, 2)).toEqual([9, 11]);
  });

  it('запись вне сетки (10:30) пересекается с 10:00 и отклоняется', async () => {
    await expect(
      booking.createAppointment({ doctorId, procedureId, dateKey: day, startMinutes: 10 * 60 + 30, patient: patient(50), source: 'admin' }),
    ).rejects.toBeInstanceOf(booking.SlotTakenError);
  });

  it('пациент из бота может записаться только в свободный слот сетки', async () => {
    await expect(
      booking.createAppointment({ doctorId, procedureId, dateKey: day, startMinutes: 9 * 60 + 15, patient: patient(51), source: 'bot', requireGridSlot: true }),
    ).rejects.toBeInstanceOf(booking.SlotTakenError);
  });

  it('отмена освобождает время, перенос на занятое время отклоняется', async () => {
    const a = await booking.createAppointment({ doctorId, procedureId, dateKey: day, startMinutes: 15 * 60, patient: patient(60), source: 'admin' });
    const b = await booking.createAppointment({ doctorId, procedureId, dateKey: day, startMinutes: 16 * 60, patient: patient(61), source: 'admin' });
    await expect(booking.rescheduleAppointment(b.id, day, 15 * 60)).rejects.toBeInstanceOf(booking.SlotTakenError);
    await booking.setAppointmentStatus(a.id, 'cancelled', { reason: 'тест' });
    await booking.rescheduleAppointment(b.id, day, 15 * 60);
    const free = await booking.freeSlotsFor(doctorId, day);
    expect(free.map((s) => s.start / 60)).toContain(16);
    expect(free.map((s) => s.start / 60)).not.toContain(15);
  });

  it('один телефон — один пациент, цена берётся из процедуры', async () => {
    const r1 = await booking.createAppointment({ doctorId, procedureId, dateKey: day, startMinutes: 17 * 60, patient: { fullName: 'Анна', phone: '90 123 45 67' }, source: 'site' });
    const p = await db.one<{ phone: string }>('SELECT phone FROM patients WHERE id = $1', [r1.patientId]);
    expect(p!.phone).toBe('+998901234567');
    const ap = await db.one<{ price_uzs: number }>('SELECT price_uzs FROM appointments WHERE id = $1', [r1.id]);
    expect(ap!.price_uzs).toBe(100000);
  });
});
