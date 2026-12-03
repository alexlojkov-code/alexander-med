import { requireAdmin } from '@/server/auth';
import { q } from '@/server/db';
import { archiveProcedureAction, saveProcedureAction } from '@/server/actions';
import { Empty, Flash, PageHead, sp, type SP } from '@/admin/ui';

export default async function ProceduresPage({ searchParams }: { searchParams: SP }) {
  await requireAdmin('owner');
  const s = await searchParams;
  const rows = await q<{ id: number; name: string; direction: string; price_uzs: number; is_public: boolean; archived_at: Date | null; doctors: string | null }>(
    `SELECT p.id, p.name, p.direction, p.price_uzs, p.is_public, p.archived_at,
       (SELECT string_agg(d.full_name, ', ' ORDER BY d.sort) FROM doctor_procedures dp JOIN doctors d ON d.id = dp.doctor_id
        WHERE dp.procedure_id = p.id AND d.archived_at IS NULL) AS doctors
     FROM procedures p ORDER BY p.archived_at NULLS FIRST, p.direction, p.sort, p.id`,
  );
  const directions = [...new Set(rows.map((r) => r.direction))];
  return (
    <>
      <PageHead title="Процедуры и цены" />
      <Flash ok={sp(s.ok)} error={sp(s.error)} />
      <p className="form-note">Новая цена действует для новых записей; у уже созданных записей цена не меняется.</p>
      {rows.length === 0 ? (
        <Empty title="Процедур пока нет">Добавьте первую процедуру формой ниже.</Empty>
      ) : (
        <div className="proc-rows">
          {rows.map((p) => (
            <div key={p.id} className={`card proc-row${p.archived_at ? ' is-muted' : ''}`}>
              <form action={saveProcedureAction} className="form-row">
                <input type="hidden" name="id" value={p.id} />
                <label className="field field--grow"><span>Название</span><input name="name" defaultValue={p.name} required maxLength={120} /></label>
                <label className="field"><span>Направление</span><input name="direction" defaultValue={p.direction} required list="directions" maxLength={80} /></label>
                <label className="field"><span>Цена, сум</span><input name="price" inputMode="numeric" defaultValue={p.price_uzs} required /></label>
                <label className="check"><input type="checkbox" name="is_public" defaultChecked={p.is_public} /> На сайте</label>
                <button className="btn">Сохранить</button>
              </form>
              <div className="proc-row__foot">
                <span className="form-note">{p.doctors ? `Проводит: ${p.doctors}` : 'Ни у одного врача не отмечена — записаться нельзя.'}</span>
                <form action={archiveProcedureAction}>
                  <input type="hidden" name="id" value={p.id} />
                  <input type="hidden" name="archive" value={p.archived_at ? '0' : '1'} />
                  <button className="btn btn--ghost btn--sm">{p.archived_at ? 'Вернуть из архива' : 'В архив'}</button>
                </form>
              </div>
            </div>
          ))}
        </div>
      )}
      <datalist id="directions">{directions.map((d) => <option key={d} value={d} />)}</datalist>

      <form action={saveProcedureAction} className="card form-row">
        <input type="hidden" name="id" value="0" />
        <label className="field field--grow"><span>Новая процедура</span><input name="name" required maxLength={120} placeholder="Консультация терапевта" /></label>
        <label className="field"><span>Направление</span><input name="direction" required list="directions" maxLength={80} /></label>
        <label className="field"><span>Цена, сум</span><input name="price" inputMode="numeric" required placeholder="200000" /></label>
        <label className="check"><input type="checkbox" name="is_public" defaultChecked /> На сайте</label>
        <button className="btn btn--primary">Добавить процедуру</button>
      </form>
    </>
  );
}
