// Создаёт сотрудника админки (по умолчанию — владельца). Пароль вводится в терминале и в код не попадает.
// Запуск: pnpm admin:create
// Без вопросов (для разработки): ADMIN_LOGIN=… ADMIN_PASSWORD=… ADMIN_NAME=… [ADMIN_ROLE=admin] pnpm admin:create
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { hash } from '@node-rs/argon2';
import pg from 'pg';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL не задан');
  process.exit(1);
}

async function ask(question: string, hidden = false) {
  const rl = createInterface({ input: stdin, output: stdout, terminal: true });
  if (hidden) {
    const r = rl as unknown as { _writeToOutput: (s: string) => void; output: NodeJS.WriteStream };
    r._writeToOutput = (s: string) => {
      if (s.startsWith(question)) r.output.write(s);
    };
  }
  const answer = await rl.question(question);
  rl.close();
  if (hidden) stdout.write('\n');
  return answer.trim();
}

const login = (process.env.ADMIN_LOGIN ?? (await ask('Логин (латиница, цифры, . _ -): '))).toLowerCase();
const fullName = process.env.ADMIN_NAME ?? (await ask('Имя и фамилия: '));
const role = (process.env.ADMIN_ROLE ?? 'owner') === 'admin' ? 'admin' : 'owner';
let password = process.env.ADMIN_PASSWORD;
if (!password) {
  password = await ask('Пароль (не меньше 10 символов): ', true);
  const again = await ask('Повторите пароль: ', true);
  if (password !== again) {
    console.error('Пароли не совпадают');
    process.exit(1);
  }
}
if (!/^[a-z0-9._-]{3,32}$/.test(login)) {
  console.error('Логин: 3–32 символа, латиница, цифры, точка, дефис, подчёркивание');
  process.exit(1);
}
if (password.length < 10) {
  console.error('Пароль должен быть не короче 10 символов');
  process.exit(1);
}

const c = new pg.Client({ connectionString: url.replace(/sslmode=(require|prefer|verify-ca)/, 'sslmode=verify-full'), ssl: /localhost|127\.0\.0\.1/.test(url) ? undefined : { rejectUnauthorized: true } });
await c.connect();
await c.query(
  `INSERT INTO admins (login, password_hash, full_name, role) VALUES ($1, $2, $3, $4)
   ON CONFLICT (login) DO UPDATE SET password_hash = EXCLUDED.password_hash, full_name = EXCLUDED.full_name,
     role = EXCLUDED.role, is_active = true`,
  [login, await hash(password), fullName || login, role],
);
await c.query('DELETE FROM admin_sessions WHERE admin_id = (SELECT id FROM admins WHERE login = $1)', [login]);
console.log(`Готово: ${login} (${role === 'owner' ? 'владелец' : 'администратор'}). Старые сессии этого логина закрыты.`);
await c.end();
