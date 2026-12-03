// Ядро записи (SPEC §5–6): свободные окна из базы, создание, перенос, отмена, статусы.
// Двойную запись к одному врачу на одно время запрещает сама база (ограничение no_double_booking);
// здесь ошибка 23P01 превращается в понятное SlotTakenError.
import { freeSlots, type DaySchedule, type Interval } from '../core/slots';
import { dateKeyOf, minutesOf, timeToMinutes, toInstant, weekdayOf } from '../core/time';
import { one, pgCode, q, tx, type Queryable } from './db';

export class SlotTakenError extends Error {
  constructor() {
    super('Это время у врача уже занято');
  }
}

export class BookingError extends Error {}

type ScheduleRow = { start_time: string; end_time: string; break_start: string | null; break_end: string | null };
type ExceptionRow = { day_off: boolean; start_time: string | null; end_time: string | null };

/** Рабочее окно врача на дату: особые часы на день, иначе недельный график; null — не принимает. */
export async function daySchedule(doctorId: number, dateKey: string, db?: Queryable): Promise<DaySchedule | null> {
  const ex = await one<ExceptionRow>(
    'SELECT day_off, start_time, end_time FROM schedule_exceptions WHERE doctor_id = $1 AND date = $2',
    [doctorId, dateKey],
    db,
  );
  if (ex) {
    if (ex.day_off || !ex.start_time || !ex.end_time) return null;
    return { start: timeToMinutes(ex.start_time), end: timeToMinutes(ex.end_time) };
  }
  const s = await one<ScheduleRow>(
    'SELECT start_time, end_time, break_start, break_end FROM schedules WHERE doctor_id = $1 AND weekday = $2',
    [doctorId, weekdayOf(dateKey)],
    db,
  );
  if (!s) return null;
  return {
    start: timeToMinutes(s.start_time),
    end: timeToMinutes(s.end_time),
    breakStart: s.break_start ? timeToMinutes(s.break_start) : undefined,
    breakEnd: s.break_end ? timeToMinutes(s.break_end) : undefined,
  };
}

/** Активные записи врача на дату — интервалы в минутах по Ташкенту. */
export async function bookedIntervals(doctorId: number, dateKey: string, db?: Queryable): Promise<Interval[]> {
  const rows = await q<{ starts_at: Date; ends_at: Date }>(
    `SELECT starts_at, ends_at FROM appointments
     WHERE doctor_id = $1 AND status <> 'cancelled' AND starts_at < $3 AND ends_at > $2`,
    [doctorId, toInstant(dateKey, 0), toInstant(dateKey, 24 * 60)],
    db,
  );
  return rows.map((r) => ({
    start: dateKeyOf(r.starts_at) < dateKey ? 0 : minutesOf(r.starts_at),
    end: dateKeyOf(r.ends_at) > dateKey ? 24 * 60 : minutesOf(r.ends_at),
  }));
}

export async function settingNumber(key: string, fallback: number) {
  const row = await one<{ value: unknown }>('SELECT value FROM settings WHERE key = $1', [key]);
  const n = Number(row?.value);
  return Number.isFinite(n) ? n : fallback;
}

/** Свободные слоты врача на дату с учётом прошедшего времени и минимального запаса до записи. */
export async function freeSlotsFor(doctorId: number, dateKey: string, now = new Date()) {
  const doctor = await one<{ session_minutes: number }>(
    'SELECT session_minutes FROM doctors WHERE id = $1 AND archived_at IS NULL',
    [doctorId],
  );
  if (!doctor) return [];
  const today = dateKeyOf(now);
  if (dateKey < today) return [];
  const [schedule, booked, lead] = await Promise.all([
    daySchedule(doctorId, dateKey),
    bookedIntervals(doctorId, dateKey),
    settingNumber('min_lead_minutes', 60),
  ]);
  return freeSlots({
    schedule,
    sessionMinutes: doctor.session_minutes,
    booked,
    nowMinutes: dateKey === today ? minutesOf(now) : undefined,
    leadMinutes: lead,
  });
}

export type NewAppointment = {
  doctorId: number;
  procedureId: number;
  dateKey: string;
  startMinutes: number;
  patient: { id: number } | { fullName: string; phone: string };
  source: 'bot' | 'site' | 'admin';
  adminId?: number;
  /** Пациенты (бот, сайт) записываются только в свободный слот сетки; администратор может поставить любое время. */
  requireGridSlot?: boolean;
};

/** Нормализует телефон к виду +998XXXXXXXXX или возвращает null. */
export function normalizePhone(raw: string) {
  const digits = raw.replace(/\D/g, '');
  const local = digits.startsWith('998') ? digits.slice(3) : digits;
  return local.length === 9 ? `+998${local}` : null;
}

export async function createAppointment(a: NewAppointment) {
  if (a.startMinutes < 0 || a.startMinutes >= 24 * 60) throw new BookingError('Неверное время начала');
  return tx(async (c) => {
    const doctor = await one<{ id: number; session_minutes: number; full_name: string }>(
      'SELECT id, session_minutes, full_name FROM doctors WHERE id = $1 AND archived_at IS NULL',
      [a.doctorId],
      c,
    );
    if (!doctor) throw new BookingError('Врач не найден или в архиве');
    const proc = await one<{ price: number }>(
      `SELECT COALESCE(dp.price_uzs, p.price_uzs) AS price
       FROM doctor_procedures dp JOIN procedures p ON p.id = dp.procedure_id
       WHERE dp.doctor_id = $1 AND dp.procedure_id = $2 AND p.archived_at IS NULL`,
      [a.doctorId, a.procedureId],
      c,
    );
    if (!proc) throw new BookingError('Этот врач не проводит выбранную процедуру');

    if (a.requireGridSlot) {
      const free = await freeSlotsFor(a.doctorId, a.dateKey);
      if (!free.some((s) => s.start === a.startMinutes)) throw new SlotTakenError();
    }

    let patientId: number;
    if ('id' in a.patient) {
      patientId = a.patient.id;
    } else {
      const phone = normalizePhone(a.patient.phone);
      if (!phone) throw new BookingError('Телефон нужен в формате +998 XX XXX-XX-XX');
      const name = a.patient.fullName.trim();
      if (name.length < 2) throw new BookingError('Укажите имя пациента');
      const p = await one<{ id: number }>(
        `INSERT INTO patients (full_name, phone) VALUES ($1, $2)
         ON CONFLICT (phone) DO UPDATE SET full_name = patients.full_name
         RETURNING id`,
        [name, phone],
        c,
      );
      patientId = p!.id;
    }

    const startsAt = toInstant(a.dateKey, a.startMinutes);
    const endsAt = toInstant(a.dateKey, a.startMinutes + doctor.session_minutes);
    try {
      await c.query('SAVEPOINT ins');
      const row = await one<{ id: number }>(
        `INSERT INTO appointments (doctor_id, procedure_id, patient_id, starts_at, ends_at, source, price_uzs, created_by_admin_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
        [a.doctorId, a.procedureId, patientId, startsAt, endsAt, a.source, proc.price, a.adminId ?? null],
        c,
      );
      await audit(c, a.adminId, 'create', 'appointment', row!.id, { doctor: doctor.full_name, date: a.dateKey, start: a.startMinutes });
      return { id: row!.id, patientId };
    } catch (e) {
      if (pgCode(e) === '23P01') throw new SlotTakenError();
      throw e;
    }
  });
}

/** Перенос: длительность — по текущему сеансу врача. Пересечение с другой записью → SlotTakenError. */
export async function rescheduleAppointment(id: number, dateKey: string, startMinutes: number, adminId?: number) {
  return tx(async (c) => {
    const ap = await one<{ session_minutes: number; status: string }>(
      `SELECT d.session_minutes, a.status FROM appointments a JOIN doctors d ON d.id = a.doctor_id WHERE a.id = $1 FOR UPDATE OF a`,
      [id],
      c,
    );
    if (!ap) throw new BookingError('Запись не найдена');
    if (ap.status === 'cancelled') throw new BookingError('Отменённую запись перенести нельзя — создайте новую');
    try {
      await c.query(
        'UPDATE appointments SET starts_at = $2, ends_at = $3, updated_at = now(), reminded_24h_at = NULL, reminded_2h_at = NULL WHERE id = $1',
        [id, toInstant(dateKey, startMinutes), toInstant(dateKey, startMinutes + ap.session_minutes)],
      );
    } catch (e) {
      if (pgCode(e) === '23P01') throw new SlotTakenError();
      throw e;
    }
    await audit(c, adminId, 'reschedule', 'appointment', id, { date: dateKey, start: startMinutes });
  });
}

export const STATUSES = ['booked', 'confirmed', 'arrived', 'completed', 'no_show', 'cancelled'] as const;
export type Status = (typeof STATUSES)[number];

export async function setAppointmentStatus(
  id: number,
  status: Status,
  opts: { adminId?: number; reason?: string; by?: 'patient' | 'admin' } = {},
) {
  return tx(async (c) => {
    const cur = await one<{ status: Status }>('SELECT status FROM appointments WHERE id = $1 FOR UPDATE', [id], c);
    if (!cur) throw new BookingError('Запись не найдена');
    if (cur.status === 'cancelled' && status !== 'cancelled') {
      throw new BookingError('Отменённую запись вернуть нельзя: время могли занять. Создайте новую запись.');
    }
    await c.query(
      `UPDATE appointments SET status = $2::appointment_status, updated_at = now(),
         cancel_reason = CASE WHEN $2::text = 'cancelled' THEN $3::text ELSE cancel_reason END,
         cancelled_by = CASE WHEN $2::text = 'cancelled' THEN $4::cancel_actor ELSE cancelled_by END
       WHERE id = $1`,
      [id, status, opts.reason ?? null, status === 'cancelled' ? (opts.by ?? 'admin') : null],
    );
    await audit(c, opts.adminId, 'status', 'appointment', id, { from: cur.status, to: status });
  });
}

export async function audit(db: Queryable, adminId: number | undefined, action: string, entity: string, entityId: number | string, diff?: unknown) {
  await db.query('INSERT INTO audit_log (admin_id, action, entity, entity_id, diff) VALUES ($1, $2, $3, $4, $5)', [
    adminId ?? null,
    action,
    entity,
    String(entityId),
    diff === undefined ? null : JSON.stringify(diff),
  ]);
}
