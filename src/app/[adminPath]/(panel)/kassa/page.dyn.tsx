// Касса: оплаты и расходы за период. Расходы видит и добавляет только владелец.
import { requireAdmin } from '@/server/auth';
import { q } from '@/server/db';
import { addExpenseAction, addExpenseCategoryAction } from '@/server/actions';
import { formatDateRu, formatInstantRu, todayKey } from '@/core/time';
import { A, Empty, Flash, PageHead, sp, type SP } from '@/admin/ui';
import { METHOD_LABEL, money } from '@/admin/labels';
import { period } from '@/admin/period';

export default async function KassaPage({ searchParams }: { searchParams: SP }) {
  const admin = await requireAdmin();
  const s = await searchParams;
  const p = period(sp(s.from), sp(s.to));
  const owner = admin.role === 'owner';

  const [pays, byMethod, expenses, cats] = await Promise.all([
    q<{ id: number; paid_at: Date; amount_uzs: number; method: string; patient: string; patient_id: number; appointment_id: number | null; doctor: string | null }>(
      `SELECT pay.id, pay.paid_at, pay.amount_uzs, pay.method, pt.full_name AS patient, pt.id AS patient_id, pay.appointment_id, d.full_name AS doctor
       FROM payments pay JOIN patients pt ON pt.id = pay.patient_id
       LEFT JOIN appointments a ON a.id = pay.appointment_id LEFT JOIN doctors d ON d.id = a.doctor_id
       WHERE pay.paid_at >= $1 AND pay.paid_at < $2 ORDER BY pay.paid_at DESC LIMIT 300`,
      [p.fromAt, p.toAt],
    ),
    q<{ method: string; sum: number; n: number }>(
      `SELECT method, sum(amount_uzs)::bigint AS sum, count(*)::int AS n FROM payments
       WHERE paid_at >= $1 AND paid_at < $2 GROUP BY method ORDER BY sum DESC`,
      [p.fromAt, p.toAt],
    ),
    owner
      ? q<{ id: number; spent_at: string; amount_uzs: number; note: string; category: string }>(
          `SELECT e.id, e.spent_at, e.amount_uzs, e.note, c.name AS category FROM expenses e JOIN expense_categories c ON c.id = e.category_id
           WHERE e.spent_at BETWEEN $1 AND $2 ORDER BY e.spent_at DESC, e.id DESC`,
          [p.from, p.to],
        )
      : Promise.resolve([]),
    owner ? q<{ id: number; name: string }>('SELECT id, name FROM expense_categories ORDER BY name') : Promise.resolve([]),
  ]);
  const income = byMethod.reduce((n, m) => n + m.sum, 0);
  const spent = expenses.reduce((n, e) => n + e.amount_uzs, 0);

  return (
    <>
      <PageHead title="Касса">
        <form className="inline-form">
          <label className="field field--inline"><span>С</span><input type="date" name="from" defaultValue={p.from} /></label>
          <label className="field field--inline"><span>По</span><input type="date" name="to" defaultValue={p.to} /></label>
          <button className="btn">Показать</button>
        </form>
      </PageHead>
      <Flash ok={sp(s.ok)} error={sp(s.error)} />

      <dl className="stats">
        <div><dt>Поступило</dt><dd>{money(income)}</dd></div>
        {byMethod.map((m) => (
          <div key={m.method}><dt>{METHOD_LABEL[m.method]}</dt><dd>{money(m.sum)}</dd></div>
        ))}
        {owner && <div><dt>Расходы</dt><dd>{money(spent)}</dd></div>}
        {owner && <div><dt>Итог</dt><dd className={income - spent < 0 ? 'warn' : undefined}>{money(income - spent)}</dd></div>}
      </dl>

      <section className="card">
        <h2>Оплаты: {formatDateRu(p.from)} — {formatDateRu(p.to)}</h2>
        {pays.length === 0 ? (
          <Empty title="За этот период оплат нет">Оплата добавляется в карточке записи кнопкой «Принять оплату».</Empty>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Когда</th><th>Пациент</th><th>Врач</th><th>Способ</th><th>Сумма</th></tr></thead>
              <tbody>
                {pays.map((x) => (
                  <tr key={x.id}>
                    <td>{x.appointment_id ? <A href={`/zapis/${x.appointment_id}`}>{formatInstantRu(x.paid_at)}</A> : formatInstantRu(x.paid_at)}</td>
                    <td><A href={`/patients/${x.patient_id}`}>{x.patient}</A></td>
                    <td>{x.doctor ?? '—'}</td>
                    <td>{METHOD_LABEL[x.method]}</td>
                    <td className="num">{money(x.amount_uzs)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {owner && (
        <div className="cols">
          <section className="card">
            <h2>Расходы</h2>
            {expenses.length === 0 ? (
              <p className="form-note">За этот период расходов нет.</p>
            ) : (
              <ul className="list">
                {expenses.map((e) => (
                  <li key={e.id}><span>{formatDateRu(e.spent_at)}</span><span>{e.category}{e.note ? `: ${e.note}` : ''}</span><strong>{money(e.amount_uzs)}</strong></li>
                ))}
              </ul>
            )}
          </section>
          <section className="card">
            <h2>Добавить расход</h2>
            {cats.length === 0 ? (
              <p className="form-note">Сначала добавьте категорию расходов, например «Аренда».</p>
            ) : (
              <form action={addExpenseAction} className="form-grid">
                <input type="hidden" name="back" value={p.query} />
                <label className="field"><span>Категория</span><select name="category" required>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
                <label className="field"><span>Сумма, сум</span><input name="amount" inputMode="numeric" required /></label>
                <label className="field"><span>Дата</span><input type="date" name="date" defaultValue={todayKey()} required /></label>
                <label className="field"><span>Комментарий</span><input name="note" maxLength={300} placeholder="Аренда за декабрь" /></label>
                <div className="form-grid__wide form-actions"><button className="btn btn--primary">Добавить расход</button></div>
              </form>
            )}
            <form action={addExpenseCategoryAction} className="form-row">
              <label className="field field--grow"><span>Новая категория</span><input name="name" maxLength={60} required placeholder="Ремонт оборудования" /></label>
              <button className="btn">Добавить категорию</button>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
