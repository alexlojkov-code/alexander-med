import { notFound } from 'next/navigation';
import { one, q } from '@/server/db';
import { savePatientAction } from '@/server/actions';
import { formatInstantRu } from '@/core/time';
import { A, Empty, Flash, PageHead, StatusBadge, sp, type SP } from '@/admin/ui';
import { METHOD_LABEL, money, phoneView } from '@/admin/labels';

export default async function PatientPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const { id } = await params;
  const s = await searchParams;
  const pid = Number(id);
  if (!Number.isInteger(pid)) notFound();
  const p = await one<{ id: number; full_name: string; phone: string; notes: string; birth_date: string | null; telegram_id: number | null; created_at: Date }>(
    'SELECT id, full_name, phone, notes, birth_date, telegram_id, created_at FROM patients WHERE id = $1',
    [pid],
  );
  if (!p) notFound();
  const [aps, pays] = await Promise.all([
    q<{ id: number; starts_at: Date; status: string; doctor: string; procedure: string; price_uzs: number }>(
      `SELECT a.id, a.starts_at, a.status, d.full_name AS doctor, pr.name AS procedure, a.price_uzs FROM appointments a
       JOIN doctors d ON d.id = a.doctor_id JOIN procedures pr ON pr.id = a.procedure_id
       WHERE a.patient_id = $1 ORDER BY a.starts_at DESC LIMIT 100`,
      [pid],
    ),
    q<{ id: number; amount_uzs: number; method: string; paid_at: Date }>(
      'SELECT id, amount_uzs, method, paid_at FROM payments WHERE patient_id = $1 ORDER BY paid_at DESC LIMIT 100',
      [pid],
    ),
  ]);
  const total = pays.reduce((n, x) => n + x.amount_uzs, 0);

  return (
    <>
      <PageHead title={p.full_name}>
        <A href={`/zapis/new?patient=${p.id}`} className="btn btn--primary">Записать на приём</A>
      </PageHead>
      <Flash ok={sp(s.ok)} error={sp(s.error)} />
      <div className="cols">
        <form action={savePatientAction} className="card form-grid">
          <input type="hidden" name="id" value={p.id} />
          <h2 className="form-grid__wide">Карточка</h2>
          <label className="field"><span>Имя и фамилия</span><input name="full_name" defaultValue={p.full_name} required maxLength={120} /></label>
          <label className="field"><span>Телефон</span><input name="phone" type="tel" defaultValue={phoneView(p.phone)} required /></label>
          <label className="field"><span>Дата рождения</span><input name="birth_date" type="date" defaultValue={p.birth_date ?? ''} /></label>
          <p className="field form-note">
            {p.telegram_id ? 'Записывается через Telegram-бота.' : 'В Telegram-боте ещё не записывался.'}
            <br />В базе с {formatInstantRu(p.created_at)}.
          </p>
          <label className="field form-grid__wide"><span>Заметки регистратуры</span><textarea name="notes" defaultValue={p.notes} rows={3} maxLength={2000} placeholder="Например: просит звонить после 18:00" /></label>
          <div className="form-grid__wide form-actions"><button className="btn btn--primary">Сохранить карточку</button></div>
        </form>

        <section className="card">
          <h2>Оплаты</h2>
          <p className="money-line">Всего оплачено <strong>{money(total)}</strong></p>
          {pays.length ? (
            <ul className="list">
              {pays.map((x) => (
                <li key={x.id}><span>{formatInstantRu(x.paid_at)}</span><span>{METHOD_LABEL[x.method]}</span><strong>{money(x.amount_uzs)}</strong></li>
              ))}
            </ul>
          ) : (
            <p className="form-note">Оплат пока нет.</p>
          )}
        </section>
      </div>

      <section className="card">
        <h2>Записи</h2>
        {aps.length === 0 ? (
          <Empty title="Записей пока нет">Запишите пациента кнопкой «Записать на приём».</Empty>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Когда</th><th>Врач</th><th>Процедура</th><th>Цена</th><th>Статус</th></tr></thead>
              <tbody>
                {aps.map((a) => (
                  <tr key={a.id}>
                    <td><A href={`/zapis/${a.id}`}>{formatInstantRu(a.starts_at)}</A></td>
                    <td>{a.doctor}</td>
                    <td>{a.procedure}</td>
                    <td className="num">{money(a.price_uzs)}</td>
                    <td><StatusBadge status={a.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
