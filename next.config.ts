import type { NextConfig } from 'next';

// STATIC_DEMO=1 — статический экспорт только лендинга для GitHub Pages (/alexander-med/).
// Админка (файлы *.dyn.tsx / *.dyn.ts) работает только на сервере (Vercel, локально) и в демо не попадает.
const demo = process.env.STATIC_DEMO === '1';
const adminPath = process.env.ADMIN_PATH;

const config: NextConfig = {
  reactStrictMode: true,
  pageExtensions: demo ? ['tsx', 'ts'] : ['tsx', 'ts', 'dyn.tsx', 'dyn.ts'],
  serverExternalPackages: ['@node-rs/argon2'],
  ...(demo
    ? { output: 'export', basePath: '/alexander-med', images: { unoptimized: true }, trailingSlash: true }
    : {
        async headers() {
          // Скрытый адрес админки не индексируется поисковиками.
          return adminPath
            ? [{ source: `/${adminPath}/:path*`, headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] }]
            : [];
        },
      }),
};

export default config;
