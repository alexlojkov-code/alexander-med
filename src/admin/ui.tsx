// Общие элементы админки (серверные компоненты, без JS в браузере).
import Link from 'next/link';
import { adminBase } from '@/server/auth';
import { STATUS_LABEL } from './labels';

export type SP = Promise<Record<string, string | string[] | undefined>>;

export const sp = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

/** Ссылка внутри админки: href относительно её скрытого адреса. */
export function A({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) {
  return (
    <Link href={`${adminBase()}${href === '/' ? '' : href}`} className={className}>
      {children}
    </Link>
  );
}

/** Сообщение после действия: ?ok=… или ?error=… */
export function Flash({ ok, error }: { ok?: string; error?: string }) {
  if (!ok && !error) return null;
  return (
    <p className={`flash ${error ? 'flash--error' : 'flash--ok'}`} role={error ? 'alert' : 'status'}>
      {error || ok}
    </p>
  );
}

export function StatusBadge({ status }: { status: string }) {
  return <span className={`badge badge--${status}`}>{STATUS_LABEL[status] ?? status}</span>;
}

export function PageHead({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <header className="page-head">
      <h1>{title}</h1>
      {children && <div className="page-head__actions">{children}</div>}
    </header>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="empty">
      <p className="empty__title">{title}</p>
      {children && <div className="empty__text">{children}</div>}
    </div>
  );
}
