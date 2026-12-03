import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

// Адрес локальной базы для интеграционных тестов — из .env.local (если файла нет, они пропускаются).
try {
  process.loadEnvFile('.env.local');
} catch {}

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 20_000, fileParallelism: false },
});
