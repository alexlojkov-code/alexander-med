// Скрытый адрес админки: сегмент должен совпасть с ADMIN_PATH, иначе — обычная 404 сайта.
// Если ADMIN_PATH или база не настроены (например, на сервере до подключения Neon), админки нет вовсе.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { hasDb } from '@/server/db';
import './admin.css';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Alexander Med — админка',
  robots: { index: false, follow: false },
};

export default async function AdminRoot({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ adminPath: string }>;
}) {
  const { adminPath } = await params;
  const expected = process.env.ADMIN_PATH;
  if (!expected || adminPath !== expected || !hasDb()) notFound();
  return <div className="adm">{children}</div>;
}
