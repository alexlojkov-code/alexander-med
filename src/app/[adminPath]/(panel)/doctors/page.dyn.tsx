import { requireAdmin } from '@/server/auth';
import { q } from '@/server/db';
import { saveDoctorAction } from '@/server/actions';
import { A, Empty, Flash, PageHead, sp, type SP } from '@/admin/ui';

export default async function DoctorsPage({ searchParams }: { searchParams: SP }) {
  await requireAdmin('owner');
  const s = await searchParams;
  const rows = await q<{ id: number; full_name: string; specialty: string; session_minutes: number; is_public: boolean; archived_at: Date | null; days: number; procs: number }>(
    `SELECT d.id, d.full_name, d.specialty, d.session_minutes, d.is_public, d.archived_at,
       (SELECT count(*) FROM schedules s WHERE s.doctor_id = d.id)::int AS days,
       (SELECT count(*) FROM doctor_procedures dp WHERE dp.doctor_id = d.id)::int AS procs
     FROM doctors d ORDER BY d.archived_at NULLS FIRST, d.sort, d.id`,
  );
  return (
    <>
      <PageHead title="Врачи и график" />
      <Flash ok={sp(s.ok)} error={sp(s.error)} />
      {rows.length === 0 ? (
        <Empty title="Врачей пока нет">Добавьте первого врача формой ниже, затем заполните его график и процедуры.</Empty>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Врач</th><th>Специальность</th><th>Приём</th><th>Рабочих дней</th><th>Процедур</th><th>На сайте</th></tr></thead>
            <tbody>
              {rows.map((d) => (
                <tr key={d.id} className={d.archived_at ? 'is-muted' : undefined}>
                  <td><A href={`/doctors/${d.id}`}>{d.full_name}</A>{d.archived_at ? ' (в архиве)' : ''}</td>
                  <td>{d.specialty}</td>
                  <td className="num">{d.session_minutes} мин</td>
                  <td className="num">{d.days || <span className="warn">нет графика</span>}</td>
                  <td className="num">{d.procs || <span className="warn">не отмечены</span>}</td>
                  <td>{d.is_public ? 'Да' : 'Скрыт'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <form action={saveDoctorAction} className="card form-grid">
        <h2 className="form-grid__wide">Добавить врача</h2>
        <label className="field"><span>Имя и фамилия</span><input name="full_name" required maxLength={120} placeholder="Дилноза Каримова" /></label>
        <label className="field"><span>Специальность</span><input name="specialty" required maxLength={80} placeholder="Кардиолог" /></label>
        <label className="field"><span>Стаж, лет</span><input name="experience_years" type="number" min={0} max={70} defaultValue={0} required /></label>
        <label className="field"><span>Длительность приёма, минут</span><input name="session_minutes" type="number" min={10} max={240} step={5} defaultValue={30} required /></label>
        <label className="field form-grid__wide"><span>О враче (для сайта и бота)</span><textarea name="bio" rows={2} maxLength={2000} /></label>
        <label className="check"><input type="checkbox" name="is_public" defaultChecked /> Показывать на сайте и в боте</label>
        <div className="form-grid__wide form-actions"><button className="btn btn--primary">Добавить врача</button></div>
      </form>
    </>
  );
}
