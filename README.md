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

Нужны Node 24, pnpm и Docker (Colima).

```bash
pnpm install
pnpm db:up          # Postgres 17 в Docker на порту 5434 (контейнер alexander-med-cloude-db)
pnpm db:migrate     # таблицы
pnpm db:seed        # демо-клиника: врачи, процедуры, графики, пациенты, записи, оплаты
pnpm admin:create   # владелец админки: логин и пароль вводятся в терминале
pnpm dev            # http://localhost:5270
```

Настройки — в `.env.local` (образец — `.env.example`): адрес базы `DATABASE_URL` и секретная часть адреса админки `ADMIN_PATH`.

## Админка

- Адрес: `http://localhost:5270/<ADMIN_PATH>`. Любой другой адрес (`/admin`, `/login`…) отдаёт 404, страницы не индексируются.
- Вход по логину и паролю (argon2), сессия 12 часов; после 5 неверных попыток вход для логина закрыт на 15 минут.
- Разделы: «День» (расписание всех врачей и свободные окна), новая запись, карточка записи (статус, оплата, перенос, отмена), пациенты, касса (оплаты и расходы), врачи и график, процедуры и цены, отчёты с выгрузкой CSV, сотрудники, журнал действий, настройки записи.
- Двойную запись к одному врачу на одно время запрещает сама база данных — и из админки, и (позже) из бота.

## Боевой сервер (Vercel + Neon)

- База — Neon (бесплатный тариф, Франкфурт), подключена к Vercel через Marketplace: `DATABASE_URL` Vercel получает сам.
- Скрытый адрес админки на сайте — переменная `ADMIN_PATH` в Vercel (Sensitive, только Production).
- Локально доступ к боевой базе лежит в `.env.neon` (не в git): адрес базы и `PROD_ADMIN_PATH`.
- Новые миграции на бой: `pnpm db:migrate:prod`. Владелец или сотрудник на бою: `pnpm admin:create:prod` (пароль вводится в терминале).

## Тесты

```bash
pnpm test   # расчёт слотов + интеграция с настоящим Postgres (20 одновременных записей → проходит одна)
```

Интеграционные тесты создают отдельную базу `alexander_med_test` и пропускаются, если локальная база не запущена.
