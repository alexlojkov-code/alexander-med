// Вход в админку (SPEC §8.1): логин + пароль (argon2id), сессия — случайный id в базе и в cookie
// (HttpOnly, SameSite=Strict, в проде Secure и префикс __Host-), срок 12 часов.
// Перебор: после 5 неудач на пару «логин + IP» вход закрыт на 15 минут. Сообщение одинаковое
// для неверного логина и неверного пароля.
import { randomBytes } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { hash, verify } from '@node-rs/argon2';
import { one, q } from './db';

const PROD = process.env.NODE_ENV === 'production';
const COOKIE = PROD ? '__Host-am_session' : 'am_session';
const TTL_HOURS = 12;
const MAX_FAILS = 5;
const LOCK_MINUTES = 15;

export type Admin = { id: number; login: string; full_name: string; role: 'owner' | 'admin' };

export const adminBase = () => `/${process.env.ADMIN_PATH ?? ''}`;

async function clientIp() {
  const h = await headers();
  return (h.get('x-forwarded-for')?.split(',')[0] ?? h.get('x-real-ip') ?? 'local').trim();
}

export async function currentAdmin(): Promise<Admin | null> {
  const sid = (await cookies()).get(COOKIE)?.value;
  if (!sid || sid.length < 32) return null;
  return one<Admin>(
    `SELECT a.id, a.login, a.full_name, a.role FROM admin_sessions s JOIN admins a ON a.id = s.admin_id
     WHERE s.id = $1 AND s.expires_at > now() AND a.is_active`,
    [sid],
  );
}

/** Требует вход; для owner-разделов — роль владельца. */
export async function requireAdmin(role?: 'owner'): Promise<Admin> {
  const admin = await currentAdmin();
  if (!admin) redirect(`${adminBase()}/login`);
  if (role === 'owner' && admin.role !== 'owner') {
    redirect(`${adminBase()}?error=${encodeURIComponent('Этот раздел доступен только владельцу клиники.')}`);
  }
  return admin;
}

// Хеш-заглушка: если логина нет, всё равно проверяем пароль — время ответа не выдаёт, существует ли логин.
let dummyHash: Promise<string> | null = null;

export async function attemptLogin(loginRaw: string, password: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const login = loginRaw.trim().toLowerCase();
  const ip = await clientIp();
  const fails = await one<{ n: number }>(
    `SELECT count(*)::int AS n FROM login_attempts
     WHERE login = $1 AND ip = $2 AND NOT success AND created_at > now() - make_interval(mins => $3)
       AND created_at > COALESCE((SELECT max(created_at) FROM login_attempts WHERE login = $1 AND ip = $2 AND success), 'epoch')`,
    [login, ip, LOCK_MINUTES],
  );
  if ((fails?.n ?? 0) >= MAX_FAILS) {
    return { ok: false, error: `Слишком много неверных попыток. Вход для этого логина закрыт на ${LOCK_MINUTES} минут.` };
  }

  const admin = await one<{ id: number; password_hash: string }>(
    'SELECT id, password_hash FROM admins WHERE login = $1 AND is_active',
    [login],
  );
  dummyHash ??= hash(randomBytes(16).toString('hex'));
  const valid = await verify(admin?.password_hash ?? (await dummyHash), password).catch(() => false);
  const success = Boolean(admin && valid);
  await q('INSERT INTO login_attempts (login, ip, success) VALUES ($1, $2, $3)', [login, ip, success]);
  if (!success || !admin) {
    const left = MAX_FAILS - (fails?.n ?? 0) - 1;
    return {
      ok: false,
      error:
        left > 0
          ? `Неверный логин или пароль. Осталось попыток: ${left}.`
          : `Неверный логин или пароль. Вход закрыт на ${LOCK_MINUTES} минут.`,
    };
  }

  const sid = randomBytes(32).toString('base64url');
  const h = await headers();
  await q(
    `INSERT INTO admin_sessions (id, admin_id, expires_at, ip, user_agent) VALUES ($1, $2, now() + make_interval(hours => $3), $4, $5)`,
    [sid, admin.id, TTL_HOURS, ip, h.get('user-agent')?.slice(0, 300) ?? null],
  );
  await q('UPDATE admins SET last_login_at = now() WHERE id = $1', [admin.id]);
  await q("DELETE FROM admin_sessions WHERE expires_at < now() - interval '1 day'");
  (await cookies()).set(COOKIE, sid, {
    httpOnly: true,
    secure: PROD,
    sameSite: 'strict',
    path: '/',
    maxAge: TTL_HOURS * 3600,
  });
  return { ok: true };
}

export async function logout() {
  const jar = await cookies();
  const sid = jar.get(COOKIE)?.value;
  if (sid) await q('DELETE FROM admin_sessions WHERE id = $1', [sid]);
  jar.delete(COOKIE);
}

export const hashPassword = (p: string) => hash(p);
