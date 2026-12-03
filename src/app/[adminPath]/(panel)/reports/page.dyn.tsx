// Отчёты за период: выручка и загрузка по врачам, неявки, откуда записываются, популярные процедуры.
import { requireAdmin } from '@/server/auth';
import { q } from '@/server/db';
import { formatDateRu } from '@/core/time';
import { A, Flash, PageHead, sp, type SP } from '@/admin/ui';
import { SOURCE_LABEL, money } from '@/admin/labels';
import { period } from '@/admin/period';

const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '—');

export default async function ReportsPage({ searchParams }: { searchParams: SP }) {
  await requireAdmin('owner');
  const s = await searchParams;
  const p = period(sp(s.from), sp(s.to));
  const [byDoctor, bySource, topProcs] = await Promise.all([
    q<{ id: number; full_name: string; total: number; completed: number; no_show: number; cancelled: number; revenue: number }>(
      `SELECT d.id, d.full_name,
         count(a.id) FILTER (WHERE a.status <> 'cancelled')::int AS total,
         count(a.id) FILTER (WHERE a.status = 'completed')::int AS completed,
         count(a.id) FILTER (WHERE a.status = 'no_show')::int AS no_show,
         count(a.id) FILTER (WHERE a.status = 'cancelled')::int AS cancelled,
         COALESCE((SELECT sum(pay.amount_uzs) FROM payments pay JOIN appointments a2 ON a2.id = pay.appointment_id
                   WHERE a2.doctor_id = d.id AND pay.paid_at >= $1 AND pay.paid_at < $2), 0)::bigint AS revenue
       FROM doctors d LEFT JOIN appointments a ON a.doctor_id = d.id AND a.starts_at >= $1 AND a.starts_at < $2
       GROUP BY d.id ORDER BY revenue DESC, d.sort`,
      [p.fromAt, p.toAt],
    ),
    q<{ source: string; n: number }>(
      `SELECT source, count(*)::int AS n FROM appointments WHERE starts_at >= $1 AND starts_at < $2 AND status <> 'cancelled'
       GROUP BY source ORDER BY n DESC`,
      [p.fromAt, p.toAt],
    ),
    q<{ name: string; n: number; sum: number }>(
      `SELECT pr.name, count(*)::int AS n, sum(a.price_uzs)::bigint AS sum FROM appointments a JOIN procedures pr ON pr.id = a.procedure_id
       WHERE a.starts_at >= $1 AND a.starts_at < $2 AND a.status = 'completed' GROUP BY pr.name ORDER BY n DESC LIMIT 10`,
      [p.fromAt, p.toAt],
    ),
  ]);
  const totals = byDoctor.reduce(
    (t, d) => ({ total: t.total + d.total, completed: t.completed + d.completed, no_show: t.no_show + d.no_show, revenue: t.revenue + d.revenue }),
    { total: 0, completed: 0, no_show: 0, revenue: 0 },
  );
  const sourceTotal = bySource.reduce((n, x) => n + x.n, 0);
  const csvHref = `${process.env.ADMIN_PATH ? `/${process.env.ADMIN_PATH}` : ''}/reports/csv?${p.query}`;

  return (
    <>
      <PageHead title="Отчёты">
        <form className="inline-form">
          <label className="field field--inline"><span>С</span><input type="date" name="from" defaultValue={p.from} /></label>
          <label className="field field--inline"><span>По</span><input type="date" name="to" defaultValue={p.to} /></label>
          <button className="btn">Показать</button>
        </form>
        <a href={csvHref} className="btn btn--ghost" download>Скачать записи (CSV)</a>
      </PageHead>
      <Flash ok={sp(s.ok)} error={sp(s.error)} />
      <p className="form-note">Период: {formatDateRu(p.from)} — {formatDateRu(p.to)}. Выручка считается по оплатам за период.</p>

      <dl className="stats">
        <div><dt>Записей</dt><dd>{totals.total}</dd></div>
        <div><dt>Приём завершён</dt><dd>{totals.completed}</dd></div>
        <div><dt>Неявки</dt><dd>{pct(totals.no_show, totals.total)}</dd></div>
        <div><dt>Выручка</dt><dd>{money(totals.revenue)}</dd></div>
      </dl>

      <section className="card">
        <h2>По врачам</h2>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Врач</th><th>Записей</th><th>Завершено</th><th>Неявки</th><th>Отмены</th><th>Выручка</th></tr></thead>
            <tbody>
              {byDoctor.map((d) => (
                <tr key={d.id}>
                  <td><A href={`/doctors/${d.id}`}>{d.full_name}</A></td>
                  <td className="num">{d.total}</td>
                  <td className="num">{d.completed}</td>
                  <td className="num">{d.no_show} ({pct(d.no_show, d.total)})</td>
                  <td className="num">{d.cancelled}</td>
                  <td className="num">{money(d.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="cols">
        <section className="card">
          <h2>Откуда записываются</h2>
          {bySource.length === 0 ? <p className="form-note">За период записей нет.</p> : (
            <ul className="bars">
              {bySource.map((x) => (
                <li key={x.source}>
                  <span>{SOURCE_LABEL[x.source]}</span>
                  <span className="bar"><span style={{ width: `${(x.n / sourceTotal) * 100}%` }} /></span>
                  <span className="num">{x.n} ({pct(x.n, sourceTotal)})</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="card">
          <h2>Популярные процедуры</h2>
          {topProcs.length === 0 ? <p className="form-note">За период завершённых приёмов нет.</p> : (
            <ul className="list">
              {topProcs.map((x) => (
                <li key={x.name}><span>{x.name}</span><span className="num">{x.n}</span><strong>{money(x.sum)}</strong></li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
