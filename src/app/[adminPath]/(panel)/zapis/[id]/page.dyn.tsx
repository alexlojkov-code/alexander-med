// Карточка записи: пациент, врач, время, статус, оплаты, перенос и отмена.
import { notFound } from 'next/navigation';
import { one, q } from '@/server/db';
import { addPaymentAction, rescheduleAction, setStatusAction } from '@/server/actions';
import { dateKeyOf, formatDateRu, formatInstantRu, minutesOf, todayKey } from '@/core/time';
import { A, Flash, PageHead, StatusBadge, sp, type SP } from '@/admin/ui';
import { METHOD_LABEL, SOURCE_LABEL, hhmm, lowerFirst, money, phoneView } from '@/admin/labels';

type Row = {
  id: number;
  starts_at: Date;
  ends_at: Date;
  status: string;
  source: string;
  price_uzs: number;
  cancel_reason: string | null;
  cancelled_by: string | null;
  created_at: Date;
  patient_id: number;
  patient: string;
  phone: string;
  doctor_id: number;
  doctor: string;
  specialty: string;
  procedure: string;
  created_by: string | null;
};

export default async function AppointmentPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const { id } = await params;
  const s = await searchParams;
  const apId = Number(id);
  if (!Number.isInteger(apId)) notFound();
  const ap = await one<Row>(
    `SELECT a.*, p.full_name AS patient, p.phone, d.full_name AS doctor, d.specialty, pr.name AS procedure, ad.full_name AS created_by
     FROM appointments a JOIN patients p ON p.id = a.patient_id JOIN doctors d ON d.id = a.doctor_id
     JOIN procedures pr ON pr.id = a.procedure_id LEFT JOIN admins ad ON ad.id = a.created_by_admin_id WHERE a.id = $1`,
    [apId],
  );
  if (!ap) notFound();
  const payments = await q<{ id: number; amount_uzs: number; method: string; paid_at: Date; admin: string | null }>(
    `SELECT pay.id, pay.amount_uzs, pay.method, pay.paid_at, ad.full_name AS admin FROM payments pay
     LEFT JOIN admins ad ON ad.id = pay.admin_id WHERE pay.appointment_id = $1 ORDER BY pay.paid_at`,
    [apId],
  );
  const paid = payments.reduce((n, p) => n + p.amount_uzs, 0);
  const left = Math.max(0, ap.price_uzs - paid);
  const date = dateKeyOf(ap.starts_at);
  const cancelled = ap.status === 'cancelled';

  const transitions: { to: string; label: string }[] = [
    { to: 'confirmed', label: 'Пациент подтвердил' },
    { to: 'arrived', label: 'Пациент пришёл' },
    { to: 'completed', label: 'Приём завершён' },
    { to: 'no_show', label: 'Не пришёл' },
  ].filter((t) => t.to !== ap.status);

  return (
    <>
      <PageHead title={`Запись № ${ap.id}`}>
        <A href={`/?date=${date}`} className="btn btn--ghost">
          К дню {formatDateRu(date)}
        </A>
      </PageHead>
      <Flash ok={sp(s.ok)} error={sp(s.error)} />

      <div className="cols">
        <section className="card">
          <div className="card__head">
            <h2>{ap.procedure}</h2>
            <StatusBadge status={ap.status} />
          </div>
          <dl className="facts">
            <div><dt>Время</dt><dd>{formatDateRu(date)}, {hhmm(minutesOf(ap.starts_at))}–{hhmm(minutesOf(ap.ends_at))}</dd></div>
            <div><dt>Врач</dt><dd><A href={`/doctors/${ap.doctor_id}`}>{ap.doctor}</A>, {lowerFirst(ap.specialty)}</dd></div>
            <div><dt>Пациент</dt><dd><A href={`/patients/${ap.patient_id}`}>{ap.patient}</A>, <a href={`tel:${ap.phone}`}>{phoneView(ap.phone)}</a></dd></div>
            <div><dt>Цена</dt><dd>{money(ap.price_uzs)}</dd></div>
            <div><dt>Откуда запись</dt><dd>{SOURCE_LABEL[ap.source]}{ap.created_by ? `, ${ap.created_by}` : ''}</dd></div>
            <div><dt>Создана</dt><dd>{formatInstantRu(ap.created_at)}</dd></div>
            {cancelled && (
              <div><dt>Отмена</dt><dd>{ap.cancelled_by === 'patient' ? 'отменил пациент' : 'отменила клиника'}{ap.cancel_reason ? `: ${ap.cancel_reason}` : ''}</dd></div>
            )}
          </dl>

          {!cancelled && (
            <div className="btn-row">
              {transitions.map((t) => (
                <form key={t.to} action={setStatusAction}>
                  <input type="hidden" name="id" value={ap.id} />
                  <input type="hidden" name="status" value={t.to} />
                  <button className="btn">{t.label}</button>
                </form>
              ))}
            </div>
          )}
        </section>

        <section className="card">
          <h2>Оплата</h2>
          <p className="money-line">
            Оплачено <strong>{money(paid)}</strong> из {money(ap.price_uzs)}
            {left > 0 ? `, к оплате ${money(left)}` : ''}
          </p>
          {payments.length > 0 && (
            <ul className="list">
              {payments.map((p) => (
                <li key={p.id}>
                  <span>{formatInstantRu(p.paid_at)}</span>
                  <span>{METHOD_LABEL[p.method]}</span>
                  <strong>{money(p.amount_uzs)}</strong>
                </li>
              ))}
            </ul>
          )}
          {!cancelled && (
            <form action={addPaymentAction} className="form-row">
              <input type="hidden" name="id" value={ap.id} />
              <label className="field">
                <span>Сумма, сум</span>
                <input name="amount" inputMode="numeric" defaultValue={left || ''} required />
              </label>
              <label className="field">
                <span>Способ</span>
                <select name="method" defaultValue="cash">
                  {Object.entries(METHOD_LABEL).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </label>
              <button className="btn btn--primary">Принять оплату</button>
            </form>
          )}
        </section>
      </div>

      {!cancelled && (
        <div className="cols">
          <section className="card">
            <h2>Перенести</h2>
            <form action={rescheduleAction} className="form-row">
              <input type="hidden" name="id" value={ap.id} />
              <label className="field">
                <span>Дата</span>
                <input type="date" name="date" defaultValue={date} min={todayKey()} required />
              </label>
              <label className="field">
                <span>Время</span>
                <input type="time" name="time" defaultValue={hhmm(minutesOf(ap.starts_at))} step={300} required />
              </label>
              <button className="btn">Перенести запись</button>
            </form>
            <p className="form-note">Свободное время врача видно в разделе «День». Пересечение с другой записью система не пропустит.</p>
          </section>

          <section className="card card--danger">
            <h2>Отменить запись</h2>
            <form action={setStatusAction} className="form-row">
              <input type="hidden" name="id" value={ap.id} />
              <input type="hidden" name="status" value="cancelled" />
              <label className="field">
                <span>Причина (необязательно)</span>
                <input name="reason" placeholder="Пациент заболел" maxLength={200} />
              </label>
              <button className="btn btn--danger">Отменить запись</button>
            </form>
            <p className="form-note">Время сразу освободится для других пациентов. Отмену нельзя вернуть — только создать запись заново.</p>
          </section>
        </div>
      )}
    </>
  );
}
