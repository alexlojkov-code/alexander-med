// Новая запись из регистратуры: врач и дата → свободное время и процедуры врача → пациент.
import { freeSlotsFor } from '@/server/booking';
import { one, q } from '@/server/db';
import { createAppointmentAction } from '@/server/actions';
import { addDays, formatDateRu, isDateKey, todayKey } from '@/core/time';
import { A, Empty, Flash, PageHead, sp, type SP } from '@/admin/ui';
import { hhmm, lowerFirst, money, phoneView } from '@/admin/labels';

export default async function NewAppointmentPage({ searchParams }: { searchParams: SP }) {
  const s = await searchParams;
  const today = todayKey();
  const doctorId = Number(sp(s.doctor)) || 0;
  const date = isDateKey(sp(s.date)) && sp(s.date) >= today ? sp(s.date) : today;
  const wantedTime = sp(s.time);

  const patientId = Number(sp(s.patient)) || 0;
  const patient = patientId ? await one<{ full_name: string; phone: string }>('SELECT full_name, phone FROM patients WHERE id = $1', [patientId]) : null;
  const phone = patient ? phoneView(patient.phone) : sp(s.phone);
  const name = patient?.full_name ?? sp(s.name);

  const doctors = await q<{ id: number; full_name: string; specialty: string; session_minutes: number }>(
    'SELECT id, full_name, specialty, session_minutes FROM doctors WHERE archived_at IS NULL ORDER BY sort, id',
  );
  const doctor = doctors.find((d) => d.id === doctorId);
  const [procs, free] = doctor
    ? await Promise.all([
        q<{ id: number; name: string; price: number }>(
          `SELECT p.id, p.name, COALESCE(dp.price_uzs, p.price_uzs) AS price FROM doctor_procedures dp
           JOIN procedures p ON p.id = dp.procedure_id WHERE dp.doctor_id = $1 AND p.archived_at IS NULL ORDER BY p.sort, p.id`,
          [doctor.id],
        ),
        freeSlotsFor(doctor.id, date),
      ])
    : [[], []];

  return (
    <>
      <PageHead title="Новая запись" />
      <Flash ok={sp(s.ok)} error={sp(s.error)} />

      <form className="card form-row" method="get">
        <input type="hidden" name="phone" value={phone} />
        <input type="hidden" name="name" value={name} />
        <label className="field">
          <span>Врач</span>
          <select name="doctor" defaultValue={doctorId || ''} required>
            <option value="" disabled>
              Выберите врача
            </option>
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.full_name}, {lowerFirst(d.specialty)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Дата</span>
          <input type="date" name="date" defaultValue={date} min={today} max={addDays(today, 90)} required />
        </label>
        <button className="btn">Показать свободное время</button>
      </form>

      {!doctor ? (
        <Empty title="Выберите врача и дату">Покажем свободное время врача и процедуры, которые он проводит.</Empty>
      ) : procs.length === 0 ? (
        <Empty title={`У врача ${doctor.full_name} не отмечены процедуры`}>
          Отметьте процедуры в карточке врача в разделе «Врачи и график» — без них записаться к врачу нельзя.
        </Empty>
      ) : (
        <form action={createAppointmentAction} className="card form-grid">
          <input type="hidden" name="doctor" value={doctor.id} />
          <input type="hidden" name="date" value={date} />
          <p className="form-grid__wide form-note">
            {doctor.full_name}, {formatDateRu(date)}. Приём длится {doctor.session_minutes} минут.
          </p>

          <label className="field">
            <span>Процедура</span>
            <select name="procedure" required defaultValue={procs.length === 1 ? procs[0].id : ''}>
              {procs.length > 1 && (
                <option value="" disabled>
                  Выберите процедуру
                </option>
              )}
              {procs.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {money(p.price)}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>Время</span>
            {free.length ? (
              <select name="time" defaultValue={free.some((f) => hhmm(f.start) === wantedTime) ? wantedTime : hhmm(free[0].start)}>
                {free.map((f) => (
                  <option key={f.start} value={hhmm(f.start)}>
                    {hhmm(f.start)}–{hhmm(f.end)}
                  </option>
                ))}
              </select>
            ) : (
              <span className="field__empty">В этот день свободного времени нет — выберите другую дату или укажите время вручную.</span>
            )}
          </label>

          <label className="field">
            <span>Другое время (вне сетки)</span>
            <input type="time" name="custom_time" step={300} />
            <small>Заполните, только если пациенту нужно время не из списка. Пересечение с другой записью система не пропустит.</small>
          </label>

          <label className="field">
            <span>Телефон пациента</span>
            <input name="phone" type="tel" inputMode="tel" placeholder="+998 90 123-45-67" defaultValue={phone} required autoComplete="off" />
          </label>
          <label className="field">
            <span>Имя и фамилия</span>
            <input name="name" defaultValue={name} placeholder="Шахноза Алимова" autoComplete="off" />
            <small>Для пациента, который уже есть в базе, достаточно телефона.</small>
          </label>

          <div className="form-grid__wide form-actions">
            <button className="btn btn--primary">Записать пациента</button>
            <A href={`/?date=${date}`} className="btn btn--ghost">
              Отмена
            </A>
          </div>
        </form>
      )}
    </>
  );
}
