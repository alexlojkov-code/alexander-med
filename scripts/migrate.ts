// Применяет SQL-миграции из db/migrations по порядку, каждую — в своей транзакции.
// Запуск: pnpm db:migrate  (адрес базы — DATABASE_URL из .env.local или окружения)
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL не задан');
  process.exit(1);
}

const dir = join(import.meta.dirname, '..', 'db', 'migrations');
const client = new pg.Client({
  connectionString: url.replace(/sslmode=(require|prefer|verify-ca)/, 'sslmode=verify-full'),
  ssl: /localhost|127\.0\.0\.1/.test(url) ? undefined : { rejectUnauthorized: true },
});
await client.connect();
await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
const done = new Set((await client.query('SELECT name FROM schema_migrations')).rows.map((r) => r.name as string));

let applied = 0;
for (const file of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
  if (done.has(file)) continue;
  const sql = readFileSync(join(dir, file), 'utf8');
  try {
    await client.query('BEGIN');
    await client.query(sql);
    await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
    await client.query('COMMIT');
    console.log(`применена ${file}`);
    applied++;
  } catch (e) {
    await client.query('ROLLBACK');
    console.error(`ошибка в ${file}:`, (e as Error).message);
    process.exit(1);
  }
}
console.log(applied ? `готово, новых миграций: ${applied}` : 'база актуальна');
await client.end();
