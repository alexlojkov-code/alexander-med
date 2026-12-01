# Alexander Med

Проект на тему медицинской клиники. Что именно строим — описание появится здесь.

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
