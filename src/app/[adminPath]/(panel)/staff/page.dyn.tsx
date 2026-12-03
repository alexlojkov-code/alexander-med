import { requireAdmin } from '@/server/auth';
import { q } from '@/server/db';
import { createStaffAction, resetStaffPasswordAction, toggleStaffAction } from '@/server/actions';
import { formatInstantRu } from '@/core/time';
import { Flash, PageHead, sp, type SP } from '@/admin/ui';
import { ROLE_LABEL } from '@/admin/labels';

export default async function StaffPage({ searchParams }: { searchParams: SP }) {
  const me = await requireAdmin('owner');
  const s = await searchParams;
  const rows = await q<{ id: number; login: string; full_name: string; role: string; is_active: boolean; last_login_at: Date | null }>(
    'SELECT id, login, full_name, role, is_active, last_login_at FROM admins ORDER BY is_active DESC, role DESC, full_name',
  );
  return (
    <>
      <PageHead title="Сотрудники" />
      <Flash ok={sp(s.ok)} error={sp(s.error)} />
      <p className="form-note">Администратор ведёт записи, пациентов и оплаты. Владелец — всё, включая врачей, цены, расходы, отчёты и доступы.</p>
      <div className="staff">
        {rows.map((r) => (
          <section key={r.id} className={`card${r.is_active ? '' : ' is-muted'}`}>
            <div className="card__head">
              <h2>{r.full_name}</h2>
              <span className="badge">{ROLE_LABEL[r.role]}{r.is_active ? '' : ', доступ отключён'}</span>
            </div>
            <p className="form-note">Логин: {r.login}. {r.last_login_at ? `Последний вход: ${formatInstantRu(r.last_login_at)}.` : 'Ещё не входил.'}</p>
            <div className="btn-row">
              <form action={resetStaffPasswordAction} className="form-row">
                <input type="hidden" name="id" value={r.id} />
                <label className="field"><span>Новый пароль</span><input name="password" type="password" minLength={10} autoComplete="new-password" required /></label>
                <button className="btn">Сменить пароль</button>
              </form>
              {r.id !== me.id && (
                <form action={toggleStaffAction}>
                  <input type="hidden" name="id" value={r.id} />
                  <input type="hidden" name="active" value={r.is_active ? '0' : '1'} />
                  <button className={`btn ${r.is_active ? 'btn--danger' : ''}`}>{r.is_active ? 'Отключить доступ' : 'Включить доступ'}</button>
                </form>
              )}
            </div>
          </section>
        ))}
      </div>

      <form action={createStaffAction} className="card form-grid">
        <h2 className="form-grid__wide">Добавить сотрудника</h2>
        <label className="field"><span>Имя и фамилия</span><input name="full_name" required maxLength={120} /></label>
        <label className="field"><span>Логин</span><input name="login" required pattern="[a-z0-9._\-]{3,32}" spellCheck={false} autoCapitalize="none" placeholder="reception" /><small>Латиница, цифры, точка, дефис: 3–32 символа.</small></label>
        <label className="field"><span>Роль</span><select name="role" defaultValue="admin"><option value="admin">Администратор</option><option value="owner">Владелец</option></select></label>
        <label className="field"><span>Пароль</span><input name="password" type="password" minLength={10} required autoComplete="new-password" /><small>Не короче 10 символов. Передайте сотруднику лично, не в чате.</small></label>
        <div className="form-grid__wide form-actions"><button className="btn btn--primary">Добавить сотрудника</button></div>
      </form>
    </>
  );
}
