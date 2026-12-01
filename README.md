# Alexander Med

Автоматизация медицинской клиники: лендинг (AWWWARDS), Telegram-бот записи к врачу и админ-панель учёта. План — [PLAN.md](PLAN.md), требования — [PRD.md](PRD.md), техника — [SPEC.md](SPEC.md), дизайн — [DESIGN.md](DESIGN.md).

## Ссылки

- Боевой сайт: https://alexander-med-uz.vercel.app (Vercel-проект `alexander-med`; push в `main` публикует сам)
- Демо: https://alexlojkov-code.github.io/alexander-med/ (GitHub Pages)
- Репозиторий: https://github.com/alexlojkov-code/alexander-med

## Устройство

- Next.js 16 (App Router) + TypeScript, pnpm. Лендинг в режиме AWWWARDS: GSAP (ScrollTrigger, SplitText, Flip), Lenis, three.js через react-three-fiber, liquid glass на SVG-фильтрах.
- `src/core/slots.ts` — расчёт свободных окон врача (тесты в `tests/`).
- `src/data/clinic.ts` — демо-данные клиники до подключения базы данных.
- `src/components/` — секции лендинга, WebGL-фон (`Scene.tsx`), прелоадер с появлением логотипа, liquid glass (`LiquidGlass.tsx`), логотип (`Logo.tsx`).
- Демо на GitHub Pages — статический экспорт (`pnpm build:demo`).

## Локально

```bash
pnpm install
pnpm dev
```

Сайт откроется на http://localhost:5270. Тесты — `pnpm test`, сборка — `pnpm build`.
