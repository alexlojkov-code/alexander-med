'use server';
// Серверные действия админки. Каждое: проверяет вход и роль, проверяет данные (zod),
// пишет в журнал и возвращает на страницу с сообщением ?ok=… или ?error=…
// Защиту от подделки запросов (CSRF) даёт сам Next: действия принимаются только со своего Origin,
// плюс cookie сессии SameSite=Strict.
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { attemptLogin, adminBase, hashPassword, logout, requireAdmin } from './auth';
import {
  BookingError,
  SlotTakenError,
  STATUSES,
  audit,
  createAppointment,
  normalizePhone,
  rescheduleAppointment,
  setAppointmentStatus,
} from './booking';
import { one, pgCode, pool, q, tx } from './db';
import { isDateKey, timeToMinutes } from '../core/time';

const go = (path: string, kind?: 'ok' | 'error', text?: string) => {
  const url = `${adminBase()}${path === '/' ? '' : path}`;
  if (!kind || !text) return url;
  return `${url}${url.includes('?') ? '&' : '?'}${kind}=${encodeURIComponent(text)}`;
};

function errorText(e: unknown) {
  if (e instanceof SlotTakenError) return 'Это время у врача уже занято другой записью. Выберите другое время.';
  if (e instanceof BookingError) return e.message;
  if (e instanceof z.ZodError) return e.issues[0]?.message ?? 'Проверьте заполнение формы.';
  if (pgCode(e) === '23505') return 'Такая запись уже есть — проверьте, нет ли дубля.';
  if (pgCode(e) === '23514') return 'Значение вне допустимых границ — проверьте числа и время.';
  console.error('[admin action]', e);
  return 'Не получилось сохранить. Попробуйте ещё раз — если ошибка повторится, сообщите разработчику.';
}

/** Выполнить и вернуться: при успехе — на okPath, при ошибке — на failPath с текстом ошибки. */
async function run(fn: () => Promise<{ path: string; ok: string }>, failPath: string): Promise<never> {
  let target: string;
  try {
    const r = await fn();
    target = go(r.path, 'ok', r.ok);
  } catch (e) {
    target = go(failPath, 'error', errorText(e));
  }
  redirect(target);
}

const str = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();
const num = (fd: FormData, k: string) => Number(String(fd.get(k) ?? '').replace(/\s/g, ''));
const time = z.string().regex(/^\d{2}:\d{2}$/, 'Время укажите в формате ЧЧ:ММ');
const date = z.string().refine(isDateKey, 'Укажите дату');
const id = z.number({ message: 'Не хватает номера записи' }).int().positive();
const amount = z.number({ message: 'Сумма должна быть числом' }).int('Сумма — целое число сумов').positive('Сумма должна быть больше нуля').max(1_000_000_000, 'Слишком большая сумма');

// ---------- вход ----------

export async function loginAction(fd: FormData) {
  const r = await attemptLogin(str(fd, 'login'), String(fd.get('password') ?? ''));
  redirect(r.ok ? go('/') : go('/login', 'error', r.error));
}

export async function logoutAction() {
  await logout();
  redirect(go('/login', 'ok', 'Вы вышли из админки.'));
}

// ---------- записи ----------

export async function createAppointmentAction(fd: FormData) {
  const admin = await requireAdmin();
  const back = `/zapis/new?doctor=${str(fd, 'doctor')}&date=${str(fd, 'date')}&phone=${encodeURIComponent(str(fd, 'phone'))}&name=${encodeURIComponent(str(fd, 'name'))}`;
  await run(async () => {
    const data = z
      .object({ doctorId: id, procedureId: z.number().int().positive('Выберите процедуру'), date, time, phone: z.string().min(1, 'Укажите телефон пациента'), name: z.string() })
      .parse({ doctorId: num(fd, 'doctor'), procedureId: num(fd, 'procedure'), date: str(fd, 'date'), time: str(fd, 'custom_time') || str(fd, 'time'), phone: str(fd, 'phone'), name: str(fd, 'name') });
    const phone = normalizePhone(data.phone);
    if (!phone) throw new BookingError('Телефон нужен в формате +998 XX XXX-XX-XX.');
    const existing = await one<{ id: number }>('SELECT id FROM patients WHERE phone = $1', [phone]);
    if (!existing && data.name.length < 2) throw new BookingError('Новый пациент: укажите имя и фамилию.');
    const r = await createAppointment({
      doctorId: data.doctorId,
      procedureId: data.procedureId,
      dateKey: data.date,
      startMinutes: timeToMinutes(data.time),
      patient: existing ? { id: existing.id } : { fullName: data.name, phone },
      source: 'admin',
      adminId: admin.id,
    });
    return { path: `/zapis/${r.id}`, ok: 'Запись создана.' };
  }, back);
}

export async function setStatusAction(fd: FormData) {
  const admin = await requireAdmin();
  const apId = num(fd, 'id');
  await run(async () => {
    const status = z.enum(STATUSES).parse(str(fd, 'status'));
    await setAppointmentStatus(id.parse(apId), status, { adminId: admin.id, reason: str(fd, 'reason') || undefined, by: 'admin' });
    return { path: `/zapis/${apId}`, ok: status === 'cancelled' ? 'Запись отменена, время освободилось.' : 'Статус обновлён.' };
  }, `/zapis/${apId}`);
}

export async function rescheduleAction(fd: FormData) {
  const admin = await requireAdmin();
  const apId = num(fd, 'id');
  await run(async () => {
    const d = date.parse(str(fd, 'date'));
    const t = time.parse(str(fd, 'time'));
    await rescheduleAppointment(id.parse(apId), d, timeToMinutes(t), admin.id);
    return { path: `/zapis/${apId}`, ok: 'Запись перенесена.' };
  }, `/zapis/${apId}`);
}

export async function addPaymentAction(fd: FormData) {
  const admin = await requireAdmin();
  const apId = num(fd, 'id');
  await run(async () => {
    const sum = amount.parse(num(fd, 'amount'));
    const method = z.enum(['cash', 'card', 'click', 'payme', 'transfer'], { message: 'Выберите способ оплаты' }).parse(str(fd, 'method'));
    const ap = await one<{ patient_id: number }>('SELECT patient_id FROM appointments WHERE id = $1', [id.parse(apId)]);
    if (!ap) throw new BookingError('Запись не найдена.');
    const p = await one<{ id: number }>(
      'INSERT INTO payments (appointment_id, patient_id, amount_uzs, method, admin_id) VALUES ($1, $2, $3, $4, $5) RETURNING id',
      [apId, ap.patient_id, sum, method, admin.id],
    );
    await audit(pool(), admin.id, 'payment', 'appointment', apId, { payment: p!.id, amount: sum, method });
    return { path: `/zapis/${apId}`, ok: 'Оплата добавлена.' };
  }, `/zapis/${apId}`);
}

// ---------- пациенты ----------

export async function savePatientAction(fd: FormData) {
  const admin = await requireAdmin();
  const pid = num(fd, 'id');
  await run(async () => {
    const phone = normalizePhone(str(fd, 'phone'));
    if (!phone) throw new BookingError('Телефон нужен в формате +998 XX XXX-XX-XX.');
    const name = z.string().min(2, 'Укажите имя и фамилию').max(120).parse(str(fd, 'full_name'));
    const birth = str(fd, 'birth_date');
    await q('UPDATE patients SET full_name = $2, phone = $3, notes = $4, birth_date = $5 WHERE id = $1', [
      id.parse(pid), name, phone, str(fd, 'notes').slice(0, 2000), birth && isDateKey(birth) ? birth : null,
    ]);
    await audit(pool(), admin.id, 'update', 'patient', pid);
    return { path: `/patients/${pid}`, ok: 'Карточка пациента сохранена.' };
  }, `/patients/${pid}`);
}

// ---------- врачи ----------

const doctorSchema = z.object({
  full_name: z.string().min(3, 'Укажите имя и фамилию врача').max(120),
  specialty: z.string().min(2, 'Укажите специальность').max(80),
  bio: z.string().max(2000),
  experience_years: z.number({ message: 'Стаж — число лет' }).int().min(0).max(70, 'Стаж не больше 70 лет'),
  session_minutes: z.number({ message: 'Длительность приёма — число минут' }).int().min(10, 'Приём не короче 10 минут').max(240, 'Приём не длиннее 240 минут'),
});

export async function saveDoctorAction(fd: FormData) {
  const admin = await requireAdmin('owner');
  const did = num(fd, 'id');
  await run(async () => {
    const d = doctorSchema.parse({
      full_name: str(fd, 'full_name'), specialty: str(fd, 'specialty'), bio: str(fd, 'bio'),
      experience_years: num(fd, 'experience_years'), session_minutes: num(fd, 'session_minutes'),
    });
    const isPublic = fd.get('is_public') === 'on';
    if (did) {
      await q(
        'UPDATE doctors SET full_name=$2, specialty=$3, bio=$4, experience_years=$5, session_minutes=$6, is_public=$7 WHERE id=$1',
        [did, d.full_name, d.specialty, d.bio, d.experience_years, d.session_minutes, isPublic],
      );
      await audit(pool(), admin.id, 'update', 'doctor', did, d);
      return { path: `/doctors/${did}`, ok: 'Данные врача сохранены. Новая длительность приёма действует для новых записей.' };
    }
    const slug = `${d.full_name.split(' ').pop()!.toLowerCase().replace(/[^a-zа-яё0-9]/gi, '')}-${Date.now().toString(36)}`;
    const r = await one<{ id: number }>(
      `INSERT INTO doctors (slug, full_name, specialty, bio, experience_years, session_minutes, is_public, sort)
       VALUES ($1,$2,$3,$4,$5,$6,$7,(SELECT COALESCE(max(sort),0)+1 FROM doctors)) RETURNING id`,
      [slug, d.full_name, d.specialty, d.bio, d.experience_years, d.session_minutes, isPublic],
    );
    await audit(pool(), admin.id, 'create', 'doctor', r!.id, d);
    return { path: `/doctors/${r!.id}`, ok: 'Врач добавлен. Заполните график и процедуры — без них записаться к врачу нельзя.' };
  }, did ? `/doctors/${did}` : '/doctors');
}

export async function archiveDoctorAction(fd: FormData) {
  const admin = await requireAdmin('owner');
  const did = num(fd, 'id');
  await run(async () => {
    const archive = str(fd, 'archive') === '1';
    await q(`UPDATE doctors SET archived_at = ${archive ? 'now()' : 'NULL'} WHERE id = $1`, [id.parse(did)]);
    await audit(pool(), admin.id, archive ? 'archive' : 'restore', 'doctor', did);
    return { path: `/doctors/${did}`, ok: archive ? 'Врач в архиве: новые записи к нему закрыты, история сохранена.' : 'Врач снова принимает записи.' };
  }, `/doctors/${did}`);
}

export async function saveScheduleAction(fd: FormData) {
  const admin = await requireAdmin('owner');
  const did = num(fd, 'id');
  await run(async () => {
    id.parse(did);
    await tx(async (c) => {
      await c.query('DELETE FROM schedules WHERE doctor_id = $1', [did]);
      for (let wd = 1; wd <= 7; wd++) {
        if (fd.get(`works_${wd}`) !== 'on') continue;
        const [start, end, bs, be] = ['start', 'end', 'break_start', 'break_end'].map((k) => str(fd, `${k}_${wd}`));
        if (!start || !end) throw new BookingError('Для рабочего дня укажите начало и конец приёма.');
        if (timeToMinutes(end) <= timeToMinutes(start)) throw new BookingError('Конец рабочего дня должен быть позже начала.');
        if (Boolean(bs) !== Boolean(be)) throw new BookingError('Для перерыва укажите и начало, и конец — или оставьте оба поля пустыми.');
        await c.query(
          'INSERT INTO schedules (doctor_id, weekday, start_time, end_time, break_start, break_end) VALUES ($1,$2,$3,$4,$5,$6)',
          [did, wd, start, end, bs || null, be || null],
        );
      }
    });
    await audit(pool(), admin.id, 'update', 'schedule', did);
    return { path: `/doctors/${did}`, ok: 'График сохранён. Уже созданные записи не изменились.' };
  }, `/doctors/${did}`);
}

export async function saveDoctorProceduresAction(fd: FormData) {
  const admin = await requireAdmin('owner');
  const did = num(fd, 'id');
  await run(async () => {
    id.parse(did);
    const all = await q<{ id: number }>('SELECT id FROM procedures');
    await tx(async (c) => {
      await c.query('DELETE FROM doctor_procedures WHERE doctor_id = $1', [did]);
      for (const p of all) {
        if (fd.get(`proc_${p.id}`) !== 'on') continue;
        const raw = str(fd, `price_${p.id}`);
        const price = raw ? amount.parse(num(fd, `price_${p.id}`)) : null;
        await c.query('INSERT INTO doctor_procedures (doctor_id, procedure_id, price_uzs) VALUES ($1,$2,$3)', [did, p.id, price]);
      }
    });
    await audit(pool(), admin.id, 'update', 'doctor_procedures', did);
    return { path: `/doctors/${did}`, ok: 'Процедуры врача сохранены.' };
  }, `/doctors/${did}`);
}

export async function addExceptionAction(fd: FormData) {
  const admin = await requireAdmin('owner');
  const did = num(fd, 'id');
  await run(async () => {
    const d = date.parse(str(fd, 'date'));
    const dayOff = str(fd, 'kind') !== 'custom';
    const start = str(fd, 'start');
    const end = str(fd, 'end');
    if (!dayOff && (!start || !end || timeToMinutes(end) <= timeToMinutes(start))) {
      throw new BookingError('Для особых часов укажите начало и конец, конец — позже начала.');
    }
    await q(
      `INSERT INTO schedule_exceptions (doctor_id, date, day_off, start_time, end_time, note) VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (doctor_id, date) DO UPDATE SET day_off = EXCLUDED.day_off, start_time = EXCLUDED.start_time,
         end_time = EXCLUDED.end_time, note = EXCLUDED.note`,
      [id.parse(did), d, dayOff, dayOff ? null : start, dayOff ? null : end, str(fd, 'note').slice(0, 200)],
    );
    const busy = await one<{ n: number }>(
      `SELECT count(*)::int AS n FROM appointments WHERE doctor_id = $1 AND status <> 'cancelled'
       AND starts_at >= ($2::date)::timestamp AT TIME ZONE 'Asia/Tashkent' AND starts_at < ($2::date + 1)::timestamp AT TIME ZONE 'Asia/Tashkent'`,
      [did, d],
    );
    await audit(pool(), admin.id, 'create', 'schedule_exception', did, { date: d, dayOff });
    return {
      path: `/doctors/${did}`,
      ok: busy?.n
        ? `Исключение сохранено. На этот день уже есть записи: ${busy.n} — перенесите или отмените их в разделе «День».`
        : 'Исключение в графике сохранено.',
    };
  }, `/doctors/${did}`);
}

export async function deleteExceptionAction(fd: FormData) {
  const admin = await requireAdmin('owner');
  const did = num(fd, 'doctor');
  await run(async () => {
    await q('DELETE FROM schedule_exceptions WHERE id = $1 AND doctor_id = $2', [num(fd, 'id'), did]);
    await audit(pool(), admin.id, 'delete', 'schedule_exception', did);
    return { path: `/doctors/${did}`, ok: 'Исключение удалено, день снова идёт по обычному графику.' };
  }, `/doctors/${did}`);
}

// ---------- процедуры ----------

export async function saveProcedureAction(fd: FormData) {
  const admin = await requireAdmin('owner');
  const pid = num(fd, 'id');
  await run(async () => {
    const p = z
      .object({
        name: z.string().min(2, 'Укажите название процедуры').max(120),
        direction: z.string().min(2, 'Укажите направление').max(80),
        price: amount,
      })
      .parse({ name: str(fd, 'name'), direction: str(fd, 'direction'), price: num(fd, 'price') });
    const isPublic = fd.get('is_public') === 'on';
    if (pid) {
      await q('UPDATE procedures SET name=$2, direction=$3, price_uzs=$4, is_public=$5 WHERE id=$1', [pid, p.name, p.direction, p.price, isPublic]);
      await audit(pool(), admin.id, 'update', 'procedure', pid, p);
      return { path: '/procedures', ok: `«${p.name}» сохранена. Новая цена действует для новых записей.` };
    }
    const slug = `p-${Date.now().toString(36)}`;
    const r = await one<{ id: number }>(
      'INSERT INTO procedures (slug, name, direction, price_uzs, is_public, sort) VALUES ($1,$2,$3,$4,$5,(SELECT COALESCE(max(sort),0)+1 FROM procedures)) RETURNING id',
      [slug, p.name, p.direction, p.price, isPublic],
    );
    await audit(pool(), admin.id, 'create', 'procedure', r!.id, p);
    return { path: '/procedures', ok: `«${p.name}» добавлена. Отметьте её у врачей, которые её проводят.` };
  }, '/procedures');
}

export async function archiveProcedureAction(fd: FormData) {
  const admin = await requireAdmin('owner');
  await run(async () => {
    const archive = str(fd, 'archive') === '1';
    await q(`UPDATE procedures SET archived_at = ${archive ? 'now()' : 'NULL'} WHERE id = $1`, [id.parse(num(fd, 'id'))]);
    await audit(pool(), admin.id, archive ? 'archive' : 'restore', 'procedure', num(fd, 'id'));
    return { path: '/procedures', ok: archive ? 'Процедура в архиве: новые записи на неё закрыты.' : 'Процедура снова доступна для записи.' };
  }, '/procedures');
}

// ---------- касса ----------

export async function addExpenseAction(fd: FormData) {
  const admin = await requireAdmin('owner');
  await run(async () => {
    const sum = amount.parse(num(fd, 'amount'));
    const d = date.parse(str(fd, 'date'));
    const cat = id.parse(num(fd, 'category'));
    await q('INSERT INTO expenses (category_id, amount_uzs, spent_at, note, admin_id) VALUES ($1,$2,$3,$4,$5)', [cat, sum, d, str(fd, 'note').slice(0, 300), admin.id]);
    await audit(pool(), admin.id, 'create', 'expense', cat, { amount: sum, date: d });
    return { path: `/kassa?${str(fd, 'back')}`, ok: 'Расход добавлен.' };
  }, `/kassa?${str(fd, 'back')}`);
}

export async function addExpenseCategoryAction(fd: FormData) {
  const admin = await requireAdmin('owner');
  await run(async () => {
    const name = z.string().min(2, 'Название категории — от 2 символов').max(60).parse(str(fd, 'name'));
    await q('INSERT INTO expense_categories (name) VALUES ($1)', [name]);
    await audit(pool(), admin.id, 'create', 'expense_category', name);
    return { path: '/kassa', ok: `Категория «${name}» добавлена.` };
  }, '/kassa');
}

// ---------- сотрудники и настройки ----------

export async function createStaffAction(fd: FormData) {
  const admin = await requireAdmin('owner');
  await run(async () => {
    const s = z
      .object({
        login: z.string().regex(/^[a-z0-9._-]{3,32}$/, 'Логин: 3–32 символа — латиница, цифры, точка, дефис'),
        full_name: z.string().min(2, 'Укажите имя сотрудника').max(120),
        role: z.enum(['owner', 'admin']),
        password: z.string().min(10, 'Пароль — не короче 10 символов').max(200),
      })
      .parse({ login: str(fd, 'login').toLowerCase(), full_name: str(fd, 'full_name'), role: str(fd, 'role'), password: String(fd.get('password') ?? '') });
    const r = await one<{ id: number }>('INSERT INTO admins (login, password_hash, full_name, role) VALUES ($1,$2,$3,$4) RETURNING id', [
      s.login, await hashPassword(s.password), s.full_name, s.role,
    ]);
    await audit(pool(), admin.id, 'create', 'admin', r!.id, { login: s.login, role: s.role });
    return { path: '/staff', ok: `Сотрудник ${s.login} добавлен. Передайте ему логин и пароль лично.` };
  }, '/staff');
}

export async function toggleStaffAction(fd: FormData) {
  const admin = await requireAdmin('owner');
  await run(async () => {
    const sid = id.parse(num(fd, 'id'));
    if (sid === admin.id) throw new BookingError('Свою учётную запись отключить нельзя.');
    const active = str(fd, 'active') === '1';
    await q('UPDATE admins SET is_active = $2 WHERE id = $1', [sid, active]);
    if (!active) await q('DELETE FROM admin_sessions WHERE admin_id = $1', [sid]);
    await audit(pool(), admin.id, active ? 'enable' : 'disable', 'admin', sid);
    return { path: '/staff', ok: active ? 'Доступ сотрудника включён.' : 'Доступ отключён, сотрудник вышел со всех устройств.' };
  }, '/staff');
}

export async function resetStaffPasswordAction(fd: FormData) {
  const admin = await requireAdmin('owner');
  await run(async () => {
    const sid = id.parse(num(fd, 'id'));
    const password = z.string().min(10, 'Пароль — не короче 10 символов').max(200).parse(String(fd.get('password') ?? ''));
    await q('UPDATE admins SET password_hash = $2 WHERE id = $1', [sid, await hashPassword(password)]);
    if (sid !== admin.id) await q('DELETE FROM admin_sessions WHERE admin_id = $1', [sid]);
    await audit(pool(), admin.id, 'reset_password', 'admin', sid);
    return { path: '/staff', ok: 'Пароль изменён.' };
  }, '/staff');
}

export async function saveSettingsAction(fd: FormData) {
  const admin = await requireAdmin('owner');
  await run(async () => {
    const s = z
      .object({
        booking_horizon_days: z.number().int().min(1, 'Запись открыта минимум на 1 день вперёд').max(90, 'Не больше 90 дней вперёд'),
        min_lead_minutes: z.number().int().min(0).max(24 * 60, 'Запас — не больше суток'),
        cancel_hours_before: z.number().int().min(0).max(72, 'Не больше 72 часов'),
      })
      .parse({
        booking_horizon_days: num(fd, 'booking_horizon_days'),
        min_lead_minutes: num(fd, 'min_lead_minutes'),
        cancel_hours_before: num(fd, 'cancel_hours_before'),
      });
    for (const [k, v] of Object.entries(s)) {
      await q('INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value', [k, JSON.stringify(v)]);
    }
    await audit(pool(), admin.id, 'update', 'settings', 'booking', s);
    return { path: '/settings', ok: 'Настройки записи сохранены.' };
  }, '/settings');
}
