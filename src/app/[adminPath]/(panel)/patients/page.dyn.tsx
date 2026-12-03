import { q } from '@/server/db';
import { formatInstantRu } from '@/core/time';
import { A, Empty, Flash, PageHead, sp, type SP } from '@/admin/ui';
import { money, phoneView } from '@/admin/labels';

export default async function PatientsPage({ searchParams }: { searchParams: SP }) {
  const s = await searchParams;
  const query = sp(s.q).slice(0, 60);
  const digits = query.replace(/\D/g, '');
  const rows = await q<{ id: number; full_name: string; phone: string; visits: number; last_visit: Date | null; paid: number }>(
    `SELECT p.id, p.full_name, p.phone,
       (SELECT count(*) FROM appointments a WHERE a.patient_id = p.id AND a.status = 'completed')::int AS visits,
       (SELECT max(starts_at) FROM appointments a WHERE a.patient_id = p.id AND a.status <> 'cancelled') AS last_visit,
       (SELECT COALESCE(sum(amount_uzs), 0) FROM payments pay WHERE pay.patient_id = p.id)::bigint AS paid
     FROM patients p
     WHERE ($1 = '' OR p.full_name ILIKE '%' || $1 || '%' OR ($2 <> '' AND p.phone LIKE '%' || $2 || '%'))
     ORDER BY last_visit DESC NULLS LAST, p.id DESC LIMIT 200`,
    [query, digits.length >= 3 ? digits : ''],
  );
  return (
    <>
      <PageHead title="Пациенты">
        <form className="inline-form" role="search">
          <label className="visually-hidden" htmlFor="pq">Поиск по имени или телефону</label>
          <input id="pq" name="q" defaultValue={query} placeholder="Имя или телефон" />
          <button className="btn">Найти</button>
        </form>
      </PageHead>
      <Flash ok={sp(s.ok)} error={sp(s.error)} />
      {rows.length === 0 ? (
        query ? (
          <Empty title={`По запросу «${query}» никого не нашли`}>Проверьте написание или поищите по последним цифрам телефона.</Empty>
        ) : (
          <Empty title="Пациентов пока нет">Они появятся после первой записи — из регистратуры или из Telegram-бота.</Empty>
        )
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr><th>Пациент</th><th>Телефон</th><th>Визитов</th><th>Последняя запись</th><th>Оплачено</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td><A href={`/patients/${r.id}`}>{r.full_name}</A></td>
                  <td className="num">{phoneView(r.phone)}</td>
                  <td className="num">{r.visits}</td>
                  <td>{r.last_visit ? formatInstantRu(r.last_visit) : '—'}</td>
                  <td className="num">{money(r.paid)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
