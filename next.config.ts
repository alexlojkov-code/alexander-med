import type { NextConfig } from 'next';

// STATIC_DEMO=1 — статический экспорт лендинга для GitHub Pages (/alexander-med/).
const demo = process.env.STATIC_DEMO === '1';

const config: NextConfig = {
  reactStrictMode: true,
  ...(demo ? { output: 'export', basePath: '/alexander-med', images: { unoptimized: true }, trailingSlash: true } : {}),
};

export default config;
