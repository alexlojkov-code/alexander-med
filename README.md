# Alexander Med

Автоматизация медицинской клиники: лендинг (AWWWARDS), Telegram-бот записи к врачу и админ-панель учёта. План — [PLAN.md](PLAN.md), требования — [PRD.md](PRD.md), техника — [SPEC.md](SPEC.md), дизайн — [DESIGN.md](DESIGN.md).

## Ссылки

- Боевой сайт: https://alexander-med-uz.vercel.app (Vercel-проект `alexander-med`; push в `main` публикует сам)
- Демо: https://alexlojkov-code.github.io/alexander-med/ (GitHub Pages)
- Репозиторий: https://github.com/alexlojkov-code/alexander-med

## Устройство

- `public/` — статика без сборки (сейчас — страница-заглушка).
- `server.mjs` — локальный сервер для проверки.
- `vercel.json` — настройки Vercel, `.github/workflows/pages.yml` — публикация демо.

## Локально

```bash
node server.mjs
```

Сайт откроется на http://localhost:5270.
