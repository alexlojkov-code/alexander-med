// Подключение к Postgres: локально — Docker (docker-compose.yml), в проде — Neon (pooled-адрес).
// Один пул на процесс; в dev переживает горячую перезагрузку через globalThis.
import pg from 'pg';

// DATE отдаём строкой «2026-12-03», а не Date в локальном поясе сервера.
pg.types.setTypeParser(1082, (v) => v);
// bigint (count(*), sum) — числом: суммы клиники далеко от предела точности.
pg.types.setTypeParser(20, (v) => Number(v));

export class DbNotConfiguredError extends Error {
  constructor() {
    super('DATABASE_URL не задан: база данных не подключена');
  }
}

export const hasDb = () => Boolean(process.env.DATABASE_URL);

/** Neon отдаёт sslmode=require; явно просим полную проверку сертификата (так pg и работает, но без предупреждения). */
export const strictSsl = (url: string) => url.replace(/sslmode=(require|prefer|verify-ca)/, 'sslmode=verify-full');

const g = globalThis as typeof globalThis & { __amPool?: pg.Pool };

export function pool() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new DbNotConfiguredError();
  g.__amPool ??= new pg.Pool({
    connectionString: strictSsl(url),
    max: 5,
    ssl: /localhost|127\.0\.0\.1/.test(url) ? undefined : { rejectUnauthorized: true },
  });
  return g.__amPool;
}

export type Queryable = Pick<pg.PoolClient, 'query'>;

export async function q<T = Record<string, unknown>>(text: string, params: unknown[] = [], db: Queryable = pool()) {
  const r = await db.query(text, params);
  return r.rows as T[];
}

export async function one<T = Record<string, unknown>>(text: string, params: unknown[] = [], db: Queryable = pool()) {
  const rows = await q<T>(text, params, db);
  return rows[0] ?? null;
}

/** Транзакция: откат при любой ошибке. */
export async function tx<T>(fn: (c: pg.PoolClient) => Promise<T>) {
  const c = await pool().connect();
  try {
    await c.query('BEGIN');
    const out = await fn(c);
    await c.query('COMMIT');
    return out;
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

/** Код ошибки Postgres (23P01 — нарушено ограничение исключения, 23505 — дубль уникального). */
export const pgCode = (e: unknown) => (e as { code?: string } | null)?.code;
