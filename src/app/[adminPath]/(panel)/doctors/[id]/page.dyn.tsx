import { notFound } from 'next/navigation';
import { requireAdmin } from '@/server/auth';
import { one, q } from '@/server/db';
import {
  addExceptionAction,
  archiveDoctorAction,
  deleteExceptionAction,
  saveDoctorAction,
  saveDoctorProceduresAction,
  saveScheduleAction,
} from '@/server/actions';
import { formatDateRu, todayKey } from '@/core/time';
import { Flash, PageHead, sp, type SP } from '@/admin/ui';
import { WEEKDAY_LABEL, money } from '@/admin/labels';

const t5 = (t: string | null) => (t ? t.slice(0, 5) : '');

export default async function DoctorPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  await requireAdmin('owner');
  const { id } = await params;
  const s = await searchParams;
  const did = Number(id);
  if (!Number.isInteger(did)) notFound();
  const d = await one<{ id: number; full_name: string; specialty: string; bio: string; experience_years: number; session_minutes: number; is_public: boolean; archived_at: Date | null }>(
    'SELECT * FROM doctors WHERE id = $1',
    [did],
  );
  if (!d) notFound();
  const [sched, procs, exceptions] = await Promise.all([
    q<{ weekday: number; start_time: string; end_time: string; break_start: string | null; break_end: string | null }>(
      'SELECT weekday, start_time, end_time, break_start, break_end FROM schedules WHERE doctor_id = $1',
      [did],
    ),
    q<{ id: number; name: string; direction: string; base: number; own: number | null; linked: boolean; archived_at: Date | null }>(
      `SELECT p.id, p.name, p.direction, p.price_uzs AS base, dp.price_uzs AS own, dp.doctor_id IS NOT NULL AS linked, p.archived_at
       FROM procedures p LEFT JOIN doctor_procedures dp ON dp.procedure_id = p.id AND dp.doctor_id = $1
       ORDER BY p.archived_at NULLS FIRST, p.direction, p.sort, p.id`,
      [did],
    ),
    q<{ id: number; date: string; day_off: boolean; start_time: string | null; end_time: string | null; note: string }>(
      'SELECT id, date, day_off, start_time, end_time, note FROM schedule_exceptions WHERE doctor_id = $1 AND date >= $2 ORDER BY date',
      [did, todayKey()],
    ),
  ]);

  return (
    <>
      <PageHead title={d.full_name}>
        <form action={archiveDoctorAction}>
          <input type="hidden" name="id" value={d.id} />
          <input type="hidden" name="archive" value={d.archived_at ? '0' : '1'} />
          <button className={`btn ${d.archived_at ? '' : 'btn--ghost'}`}>{d.archived_at ? 'Вернуть из архива' : 'Перенести в архив'}</button>
        </form>
      </PageHead>
      <Flash ok={sp(s.ok)} error={sp(s.error)} />
      {d.archived_at && <p className="flash flash--warn">Врач в архиве: новые записи к нему закрыты, на сайте и в боте он не показывается.</p>}

      <form action={saveDoctorAction} className="card form-grid">
        <input type="hidden" name="id" value={d.id} />
        <h2 className="form-grid__wide">Данные врача</h2>
        <label className="field"><span>Имя и фамилия</span><input name="full_name" defaultValue={d.full_name} required maxLength={120} /></label>
        <label className="field"><span>Специальность</span><input name="specialty" defaultValue={d.specialty} required maxLength={80} /></label>
        <label className="field"><span>Стаж, лет</span><input name="experience_years" type="number" min={0} max={70} defaultValue={d.experience_years} required /></label>
        <label className="field">
          <span>Длительность приёма, минут</span>
          <input name="session_minutes" type="number" min={10} max={240} step={5} defaultValue={d.session_minutes} required />
          <small>Сетка свободного времени строится шагом этой длительности.</small>
        </label>
        <label className="field form-grid__wide"><span>О враче (для сайта и бота)</span><textarea name="bio" rows={3} defaultValue={d.bio} maxLength={2000} /></label>
        <label className="check"><input type="checkbox" name="is_public" defaultChecked={d.is_public} /> Показывать на сайте и в боте</label>
        <div className="form-grid__wide form-actions"><button className="btn btn--primary">Сохранить данные</button></div>
      </form>

      <form action={saveScheduleAction} className="card">
        <input type="hidden" name="id" value={d.id} />
        <h2>График по дням недели</h2>
        <div className="table-wrap">
          <table className="table table--form">
            <thead><tr><th>День</th><th>Работает</th><th>Начало</th><th>Конец</th><th>Перерыв с</th><th>Перерыв до</th></tr></thead>
            <tbody>
              {WEEKDAY_LABEL.map((label, i) => {
                const wd = i + 1;
                const row = sched.find((r) => r.weekday === wd);
                return (
                  <tr key={wd}>
                    <th scope="row">{label}</th>
                    <td><input type="checkbox" name={`works_${wd}`} defaultChecked={Boolean(row)} aria-label={`${label}: работает`} /></td>
                    <td><input type="time" name={`start_${wd}`} defaultValue={t5(row?.start_time ?? '09:00')} aria-label={`${label}: начало`} /></td>
                    <td><input type="time" name={`end_${wd}`} defaultValue={t5(row?.end_time ?? '18:00')} aria-label={`${label}: конец`} /></td>
                    <td><input type="time" name={`break_start_${wd}`} defaultValue={t5(row?.break_start ?? null)} aria-label={`${label}: перерыв с`} /></td>
                    <td><input type="time" name={`break_end_${wd}`} defaultValue={t5(row?.break_end ?? null)} aria-label={`${label}: перерыв до`} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="form-actions"><button className="btn btn--primary">Сохранить график</button></div>
      </form>

      <div className="cols">
        <form action={saveDoctorProceduresAction} className="card">
          <input type="hidden" name="id" value={d.id} />
          <h2>Процедуры врача</h2>
          <p className="form-note">Отметьте, что проводит врач. Своя цена нужна, только если она отличается от базовой.</p>
          <ul className="proc-list">
            {procs.filter((p) => !p.archived_at || p.linked).map((p) => (
              <li key={p.id}>
                <label className="check">
                  <input type="checkbox" name={`proc_${p.id}`} defaultChecked={p.linked} />
                  <span>{p.name}<small>{p.direction}, базовая цена {money(p.base)}</small></span>
                </label>
                <label className="field field--inline">
                  <span className="visually-hidden">Своя цена для «{p.name}»</span>
                  <input name={`price_${p.id}`} inputMode="numeric" defaultValue={p.own ?? ''} placeholder="своя цена" />
                </label>
              </li>
            ))}
          </ul>
          <div className="form-actions"><button className="btn btn--primary">Сохранить процедуры</button></div>
        </form>

        <section className="card">
          <h2>Выходные и особые часы</h2>
          {exceptions.length > 0 ? (
            <ul className="list">
              {exceptions.map((e) => (
                <li key={e.id}>
                  <span>{formatDateRu(e.date)}</span>
                  <span>{e.day_off ? 'Не принимает' : `${t5(e.start_time)}–${t5(e.end_time)}`}{e.note ? `, ${e.note}` : ''}</span>
                  <form action={deleteExceptionAction}>
                    <input type="hidden" name="id" value={e.id} />
                    <input type="hidden" name="doctor" value={d.id} />
                    <button className="btn btn--ghost btn--sm">Удалить</button>
                  </form>
                </li>
              ))}
            </ul>
          ) : (
            <p className="form-note">Ближайшие дни идут по обычному графику.</p>
          )}
          <form action={addExceptionAction} className="form-grid">
            <input type="hidden" name="id" value={d.id} />
            <label className="field"><span>Дата</span><input type="date" name="date" min={todayKey()} required /></label>
            <label className="field">
              <span>Что в этот день</span>
              <select name="kind" defaultValue="off"><option value="off">Не принимает</option><option value="custom">Особые часы</option></select>
            </label>
            <label className="field"><span>С (для особых часов)</span><input type="time" name="start" /></label>
            <label className="field"><span>До (для особых часов)</span><input type="time" name="end" /></label>
            <label className="field form-grid__wide"><span>Причина</span><input name="note" maxLength={200} placeholder="Отпуск, конференция, больничный" /></label>
            <div className="form-grid__wide form-actions"><button className="btn">Добавить в график</button></div>
          </form>
        </section>
      </div>
    </>
  );
}
