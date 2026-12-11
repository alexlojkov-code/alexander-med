// Демо-клиника для разработки: врачи, процедуры, графики, пациенты, записи за 2 недели назад
// и неделю вперёд, оплаты и расходы. Данные врачей и цен — из src/data/clinic.ts (те же, что на лендинге).
// Запуск: pnpm db:seed (только в пустую базу) или pnpm db:reset (очистить и заполнить заново).
// Клиника вымышленная: имена и телефоны выдуманы.
import pg from 'pg';
import { doctors, procedures } from '../src/data/clinic';
import { gridSlots, type DaySchedule } from '../src/core/slots';
import { addDays, timeToMinutes, toInstant, todayKey, weekdayOf } from '../src/core/time';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL не задан');
  process.exit(1);
}
const reset = process.argv.includes('--reset');
const c = new pg.Client({ connectionString: url.replace(/sslmode=(require|prefer|verify-ca)/, 'sslmode=verify-full'), ssl: /localhost|127\.0\.0\.1/.test(url) ? undefined : { rejectUnauthorized: true } });
await c.connect();

const { rows } = await c.query('SELECT count(*)::int AS n FROM doctors');
if (rows[0].n > 0 && !reset) {
  console.log('В базе уже есть данные. Чтобы заполнить заново: pnpm db:reset');
  await c.end();
  process.exit(0);
}
if (reset) {
  await c.query(`TRUNCATE payments, expenses, expense_categories, appointments, patients, schedule_exceptions,
    schedules, doctor_procedures, procedures, doctors, audit_log, bot_sessions RESTART IDENTITY CASCADE`);
}

// Детерминированный «случай», чтобы демо-данные были одинаковыми при каждом заполнении.
let seed = 20261203;
const rnd = () => {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
};
const pick = <T>(xs: readonly T[]) => xs[Math.floor(rnd() * xs.length)];

await c.query('BEGIN');

const procId = new Map<string, number>();
for (const [i, p] of procedures.entries()) {
  const r = await c.query('INSERT INTO procedures (slug, name, direction, price_uzs, sort) VALUES ($1,$2,$3,$4,$5) RETURNING id', [
    p.slug, p.name, p.direction, p.price, i,
  ]);
  procId.set(p.slug, r.rows[0].id);
}

const weekday = { start: '09:00', end: '18:00', breakStart: '13:00', breakEnd: '14:00' };
const saturday = { start: '09:00', end: '14:00', breakStart: null, breakEnd: null };
const docIds: { id: number; slug: string; session: number; procs: number[] }[] = [];
for (const [i, d] of doctors.entries()) {
  const r = await c.query(
    `INSERT INTO doctors (slug, full_name, specialty, bio, experience_years, session_minutes, sort)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
    [d.slug, d.name, d.specialty, d.bio, d.experience, d.sessionMinutes, i],
  );
  const id = r.rows[0].id as number;
  const procs = d.procedures.map((s) => procId.get(s)!);
  for (const p of procs) await c.query('INSERT INTO doctor_procedures (doctor_id, procedure_id) VALUES ($1,$2)', [id, p]);
  for (let wd = 1; wd <= 6; wd++) {
    const s = wd === 6 ? saturday : weekday;
    await c.query(
      'INSERT INTO schedules (doctor_id, weekday, start_time, end_time, break_start, break_end) VALUES ($1,$2,$3,$4,$5,$6)',
      [id, wd, s.start, s.end, s.breakStart, s.breakEnd],
    );
  }
  docIds.push({ id, slug: d.slug, session: d.sessionMinutes, procs });
}

const today = todayKey();
// Дерматолог на конференции через 3 дня — пример выходного вне графика.
const saidova = docIds.find((d) => d.slug === 'saidova')!;
await c.query("INSERT INTO schedule_exceptions (doctor_id, date, day_off, note) VALUES ($1, $2, true, 'Конференция')", [
  saidova.id,
  addDays(today, 3),
]);

const names = [
  'Шахноза Алимова', 'Бахтиёр Каримов', 'Елена Ким', 'Отабек Рахимов', 'Малика Турсунова', 'Сардор Юлдашев',
  'Ирина Пак', 'Жасур Абдуллаев', 'Гульнора Назарова', 'Дильшод Мирзаев', 'Анна Ли', 'Фаррух Исмоилов',
  'Нодира Хасанова', 'Улугбек Сафаров', 'Мадина Эргашева', 'Тимур Ахмедов', 'Севара Холматова', 'Алишер Усмонов',
  'Ольга Цой', 'Рустам Набиев', 'Зарина Каюмова', 'Азамат Шарипов', 'Лола Джураева', 'Камрон Валиев',
];
const patientIds: number[] = [];
for (const [i, n] of names.entries()) {
  const phone = `+99890${String(1000000 + i * 37129).slice(0, 7)}`;
  const r = await c.query('INSERT INTO patients (full_name, phone, consent_at) VALUES ($1,$2, now()) RETURNING id', [n, phone]);
  patientIds.push(r.rows[0].id);
}

const nowMin = (() => {
  const t = new Date(Date.now() + 5 * 3600_000);
  return t.getUTCHours() * 60 + t.getUTCMinutes();
})();
let apCount = 0;
let payCount = 0;
for (let off = -14; off <= 6; off++) {
  const day = addDays(today, off);
  const wd = weekdayOf(day);
  if (wd === 7) continue;
  const s = wd === 6 ? saturday : weekday;
  for (const d of docIds) {
    if (d.id === saidova.id && day === addDays(today, 3)) continue;
    const sched: DaySchedule = {
      start: timeToMinutes(s.start),
      end: timeToMinutes(s.end),
      breakStart: s.breakStart ? timeToMinutes(s.breakStart) : undefined,
      breakEnd: s.breakEnd ? timeToMinutes(s.breakEnd) : undefined,
    };
    for (const slot of gridSlots(sched, d.session)) {
      if (rnd() > (off < 0 ? 0.55 : 0.4)) continue;
      const past = off < 0 || (off === 0 && slot.end <= nowMin);
      const r = rnd();
      const status = past ? (r < 0.8 ? 'completed' : r < 0.9 ? 'no_show' : 'cancelled') : r < 0.5 ? 'confirmed' : 'booked';
      const proc = pick(d.procs);
      const price = procedures.find((p) => procId.get(p.slug) === proc)!.price;
      const patient = pick(patientIds);
      const ins = await c.query(
        `INSERT INTO appointments (doctor_id, procedure_id, patient_id, starts_at, ends_at, status, source, price_uzs, cancelled_by, cancel_reason)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
        [
          d.id, proc, patient, toInstant(day, slot.start), toInstant(day, slot.end), status,
          pick(['bot', 'bot', 'bot', 'admin', 'site'] as const), price,
          status === 'cancelled' ? 'patient' : null, status === 'cancelled' ? 'Не смогу прийти' : null,
        ],
      );
      apCount++;
      if (status === 'completed') {
        await c.query('INSERT INTO payments (appointment_id, patient_id, amount_uzs, method, paid_at) VALUES ($1,$2,$3,$4,$5)', [
          ins.rows[0].id, patient, price, pick(['cash', 'card', 'card', 'click', 'payme'] as const), toInstant(day, slot.end),
        ]);
        payCount++;
      }
    }
  }
}

const cats = ['Аренда', 'Зарплаты', 'Расходные материалы', 'Коммунальные услуги', 'Реклама'];
const catIds: number[] = [];
for (const n of cats) catIds.push((await c.query('INSERT INTO expense_categories (name) VALUES ($1) RETURNING id', [n])).rows[0].id);
const expenses: [number, number, number, string][] = [
  [0, 18_000_000, -12, 'Аренда за декабрь'],
  [2, 2_400_000, -9, 'Перчатки, шприцы, бахилы'],
  [3, 1_150_000, -6, 'Электричество и вода'],
  [4, 3_000_000, -4, 'Таргет в Instagram'],
  [2, 800_000, -1, 'Гель для УЗИ'],
];
for (const [cat, amount, off, note] of expenses) {
  await c.query('INSERT INTO expenses (category_id, amount_uzs, spent_at, note) VALUES ($1,$2,$3,$4)', [catIds[cat], amount, addDays(today, off), note]);
}

await c.query('COMMIT');
console.log(`готово: врачей ${docIds.length}, процедур ${procId.size}, пациентов ${patientIds.length}, записей ${apCount}, оплат ${payCount}`);
await c.end();
