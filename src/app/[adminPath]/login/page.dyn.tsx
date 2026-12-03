import { redirect } from 'next/navigation';
import { adminBase, currentAdmin } from '@/server/auth';
import { loginAction } from '@/server/actions';
import { Flash, sp, type SP } from '@/admin/ui';
import { LogoMark } from '@/components/Logo';

export default async function LoginPage({ searchParams }: { searchParams: SP }) {
  if (await currentAdmin()) redirect(adminBase());
  const s = await searchParams;
  return (
    <main className="login">
      <form action={loginAction} className="login__card">
        <div className="login__brand">
          <LogoMark size={36} />
          <span>Alexander Med</span>
        </div>
        <h1 className="login__title">Вход в админку</h1>
        <Flash ok={sp(s.ok)} error={sp(s.error)} />
        <label className="field">
          <span>Логин</span>
          <input name="login" autoComplete="username" required autoFocus spellCheck={false} autoCapitalize="none" />
        </label>
        <label className="field">
          <span>Пароль</span>
          <input name="password" type="password" autoComplete="current-password" required />
        </label>
        <button className="btn btn--primary btn--wide">Войти</button>
        <p className="login__hint">Нет доступа или забыли пароль — обратитесь к владельцу клиники.</p>
      </form>
    </main>
  );
}
