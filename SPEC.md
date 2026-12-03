# Alexander Med — SPEC

> Отличия реализации от первой версии спеки (03.12.2026):
> - вместо Drizzle — SQL-миграции в `db/migrations` и драйвер `pg` напрямую (`src/server/db.ts`): меньше слоёв, схема в одном месте;
> - админка лежит в `src/app/[adminPath]/` с файлами `*.dyn.tsx`: так она не попадает в статическое демо на GitHub Pages; проверка скрытого адреса — в layout, без middleware;
> - локальная база — Postgres 17 на порту 5434, проект Docker Compose `alexander-med-cloude` (на машине есть другой проект с контейнером `alexander-med-db`, его не трогаем).

Версия 0.1 · 01.12.2026 · технические решения к PRD.md

## 1. Архитектура

Одно приложение Next.js на Vercel и одна база Postgres. Лендинг, админ-панель, API и вебхук бота живут в одном репозитории и пользуются одним модулем бизнес-логики — правила записи написаны один раз.

```
             ┌──────────── Vercel (один проект alexander-med) ────────────┐
Пациент ──▶  │  /            лендинг (RSC + GSAP/Lenis/WebGL)              │
Telegram ──▶ │  /api/telegram/webhook   бот (grammY)                       │
Админ ───▶   │  /<ADMIN_PATH>/…         админ-панель (вход по паролю)       │
Крон ────▶   │  /api/cron/reminders     напоминания                         │
             │            └──────▶ src/core  (слоты, запись, правила) ──────┼──▶ Postgres
             └──────────────────────────────────────────────────────────────┘   локально Docker,
                                                                                 прод — Neon
```

## 2. Стек

| Слой | Выбор | Почему |
|---|---|---|
| Фреймворк | Next.js (актуальная стабильная, App Router), TypeScript | лендинг + админка + API в одном деплое; версию сверить через Context7 на этапе 0 |
| БД | PostgreSQL 17: локально Docker (Colima), прод — Neon | ограничение исключения для защиты от двойной записи |
| ORM / миграции | Drizzle ORM + drizzle-kit | типобезопасно, SQL-миграции в репозитории, работает с Neon |
| Драйвер | `pg` (node-postgres) везде; на Neon — pooled-URL | локально и в проде один код, разница только в `DATABASE_URL` |
| Бот | grammY: вебхук на Vercel, локально long polling | зрелая библиотека, удобные inline-клавиатуры |
| Валидация | zod | общие схемы для API, админки и бота |
| Пароли | argon2id (`@node-rs/argon2`) | современный стандарт хеширования |
| Стили | CSS Modules + CSS-переменные-токены из DESIGN.md | без шаблонного вида UI-китов |
| Анимации лендинга | GSAP (ScrollTrigger, SplitText, Flip, Observer), Lenis | режим AWWWARDS |
| 3D / шейдеры | three.js через `@react-three/fiber` + `@react-three/drei`, модели — GLB из Blender | по правилам AWWWARDS для React-проектов |
| Админка: таблицы и формы | собственные компоненты + Radix Primitives (диалоги, меню, поповеры) | доступность из коробки, внешний вид свой |
| Тесты | Vitest (ядро, интеграция с настоящим Postgres), Playwright (админка, лендинг) | |
| Пакеты | pnpm (`~/.local/bin`) | как в Slotly/Karvon |

## 3. Структура репозитория

```
alexander-med/
  src/
    app/
      (site)/            лендинг: page.tsx, секции, WebGL-сцены
      [adminPath]/       админ-панель (см. §8.1 про скрытый маршрут)
      api/
        telegram/webhook/route.ts
        cron/reminders/route.ts
        public/slots/route.ts      ближайшие свободные окна для лендинга
    core/                бизнес-логика без зависимостей от Next
      slots.ts           расчёт свободных окон
      booking.ts         создание / перенос / отмена записи
      rules.ts           настройки клиники (горизонт, отмена, мин. время)
      time.ts            Asia/Tashkent, только UTC в базе
    db/
      schema.ts          схема Drizzle
      migrations/        SQL-миграции
      seed.ts            демо-клиника: 6 врачей, 15 процедур, графики, 40 записей
    bot/
      bot.ts             сборка бота, middleware
      flows/             booking, my-appointments, settings
      i18n/ru.ts, uz.ts
      keyboards.ts       календарь дат, сетка слотов
    admin/               компоненты и серверные действия админки
    lib/                 auth, audit, notify, csv
  tests/                 unit, integration, e2e
  scripts/
    dev-bot.ts           бот в режиме polling
    set-webhook.ts       регистрация вебхука после деплоя
  docker-compose.yml     postgres:17 на порту 5434
  .env.example
```

## 4. Модель данных

Все времена — `timestamptz` в UTC; отображение — Asia/Tashkent. Деньги — целые суммы в сумах (`integer`). Удаление справочников — мягкое (`archived_at`), чтобы история записей не ломалась.

```sql
-- Сотрудники админки
admins(id, login unique, password_hash, full_name, role enum('owner','admin'),
       is_active, created_at, last_login_at)
admin_sessions(id text pk /* случайные 32 байта, в cookie */, admin_id, expires_at, ip, user_agent)
login_attempts(id, login, ip, success, created_at)              -- защита от перебора
audit_log(id, admin_id, action, entity, entity_id, diff jsonb, created_at)

-- Справочники
doctors(id, slug unique, full_name_ru, full_name_uz, specialty_ru, specialty_uz,
        bio_ru, bio_uz, experience_years, photo_url,
        session_minutes int check (session_minutes between 10 and 240),
        sort, is_public, archived_at)
procedures(id, slug, name_ru, name_uz, description_ru, description_uz,
           price_uzs int, sort, is_public, archived_at)
doctor_procedures(doctor_id, procedure_id, price_uzs int null /* своя цена врача */,
                  primary key(doctor_id, procedure_id))

-- График
schedules(id, doctor_id, weekday smallint /* 1=пн … 7=вс */, start_time time, end_time time,
          break_start time null, break_end time null)
schedule_exceptions(id, doctor_id, date, kind enum('day_off','custom'),
                    start_time null, end_time null, note)

-- Пациенты и записи
patients(id, full_name, phone unique /* +998XXXXXXXXX */, telegram_id bigint unique null,
         lang enum('ru','uz'), birth_date null, notes, consent_at, created_at)
appointments(id, doctor_id, procedure_id, patient_id,
             starts_at timestamptz, ends_at timestamptz,
             status enum('booked','confirmed','arrived','completed','no_show','cancelled'),
             source enum('bot','site','admin'),
             price_uzs int, cancel_reason null, cancelled_by enum('patient','admin') null,
             reminded_24h_at null, reminded_2h_at null,
             created_by_admin_id null, created_at, updated_at,
  CONSTRAINT no_double_booking EXCLUDE USING gist (
    doctor_id WITH =,
    tstzrange(starts_at, ends_at, '[)') WITH &&
  ) WHERE (status <> 'cancelled'))
-- требует CREATE EXTENSION btree_gist (на Neon доступно)

-- Деньги
payments(id, appointment_id null, patient_id, amount_uzs, method enum('cash','card','click','payme','transfer'),
         paid_at, admin_id, note)
expense_categories(id, name)
expenses(id, category_id, amount_uzs, spent_at, note, admin_id)

-- Бот и настройки
bot_sessions(telegram_id bigint pk, state jsonb, updated_at)    -- состояние диалога между вызовами
settings(key text pk, value jsonb)   -- горизонт записи, часы отмены, мин. время до записи,
                                      -- id чата уведомлений, контакты, тексты лендинга RU/UZ
```

## 5. Расчёт свободных окон (`core/slots.ts`)

Вход: врач, дата. Выход: список начал свободных слотов.

1. Рабочее окно дня = исключение на дату, иначе `schedules` по дню недели. Нет графика или `day_off` — слотов нет.
2. Сетка: `t = start_time + k × session_minutes`, пока `t + session_minutes ≤ end_time`. Слот, пересекающий перерыв, выбрасывается; после перерыва сетка начинается заново от `break_end`.
3. Убрать слоты, пересекающиеся с записями врача в статусе ≠ `cancelled`.
4. Убрать прошедшие и те, что раньше `now + min_lead_minutes` (по умолчанию 60).
5. Дата позже `now + booking_horizon_days` (по умолчанию 14) — пусто.

Пример из ТЗ: сеанс 60 мин, график 09:00–18:00, занято 10:00–11:00 → свободны 09:00, 11:00, 12:00 … Запись, созданная в админке вне сетки (например, 10:30–11:30), закроет пересекающиеся слоты 10:00 и 11:00.

Функция чистая (данные передаются аргументами) — покрывается unit-тестами без базы.

## 6. Создание записи (`core/booking.ts`)

1. Проверить вход (zod): врач активен, делает эту процедуру, слот есть в результате `slots` на момент запроса.
2. `ends_at = starts_at + doctor.session_minutes`; цена = цена врача для процедуры или базовая цена процедуры.
3. `INSERT` в транзакции. Ошибка Postgres `23P01` (нарушено ограничение исключения) → `SlotTakenError`; бот и админка показывают «Это время только что заняли» и свежие слоты.
4. Запись в `audit_log` (для админки) и уведомление в чат клиники (для бота/сайта) — после коммита.

Перенос = обновление `starts_at/ends_at` в одной транзакции (ограничение проверяется так же). Отмена = статус `cancelled`, слот сразу освобождается.

Смена длительности сеанса врача касается только новых записей.

## 7. Telegram-бот

- Вебхук `POST /api/telegram/webhook`, проверка заголовка `X-Telegram-Bot-Api-Secret-Token`.
- Состояние диалога — в `bot_sessions` (функции Vercel не хранят память между вызовами). Короткие данные выбора — в `callback_data` (≤ 64 байт: `b:d12:p4:20261205:0900`).
- Глубокие ссылки с лендинга: `t.me/<bot>?start=d_<doctorSlug>` и `start=p_<procedureSlug>` — бот сразу открывает нужный шаг.

Ход записи:

```
/start → язык (первый раз) → меню: Записаться · Мои записи · Контакты · Язык
Записаться → «К врачу» | «На процедуру»
  К врачу: врачи → процедуры врача
  На процедуру: процедуры → врачи, которые её делают
→ дата (календарь на 14 дней, недоступные дни приглушены)
→ время (сетка свободных слотов, 3 в ряд)
→ контакт (кнопка request_contact; если пациент уже есть — пропуск)
→ согласие на обработку ПД (один раз, ссылка на политику)
→ экран подтверждения → «Записаться»
→ итог + кнопки «Добавить в календарь» (.ics), «Как добраться», «Мои записи»
```

- «Мои записи»: будущие записи, «Отменить» (до `cancel_hours_before`, по умолчанию 3 ч), «Перенести».
- Напоминания: крон каждые 15 минут выбирает записи, у которых до начала ≤ 24 ч / ≤ 2 ч и метка ещё не стоит; кнопки «Приду» (→ `confirmed`) и «Отменить».
- Уведомления в чат клиники: новая запись, отмена, перенос.
- Тексты RU/UZ в `bot/i18n`, узбекский — латиница; апостроф oʻ/gʻ — `ʻ` (U+02BB), в шрифтах сайта проверить наличие глифа.

## 8. Админ-панель

### 8.1 Скрытый маршрут и вход
- Адрес задаётся переменной `ADMIN_PATH` (например, `/ofis-7k2q9`). Middleware пропускает в `[adminPath]` только совпадающий сегмент, любой другой — обычная 404 сайта. Стандартные `/admin`, `/login`, `/wp-admin` отдают 404.
- `robots.txt` и sitemap этот адрес не упоминают; `X-Robots-Tag: noindex`.
- Вход: логин + пароль, argon2id. Сессия — случайный идентификатор в cookie `__Host-am_session` (HttpOnly, Secure, SameSite=Strict), срок 12 ч, скользящее продление. Выход удаляет сессию в базе.
- Перебор: после 5 неудач на пару логин+IP — блок на 15 минут; сообщение одинаковое для неверного логина и пароля.
- Серверные действия проверяют сессию и роль на каждом вызове; CSRF закрыт SameSite=Strict и проверкой `Origin`.
- Первый владелец создаётся скриптом `pnpm admin:create` (пароль вводится в терминале, в репозиторий не попадает).

### 8.2 Разделы
| Раздел | Что внутри | Роль |
|---|---|---|
| Сегодня | записи дня по врачам, приход/неявка/оплата в один клик, выручка дня | admin |
| Календарь | день/неделя, колонки — врачи; создать, перенести перетаскиванием, отменить | admin |
| Пациенты | поиск по имени/телефону, карточка, история визитов и оплат, заметки | admin |
| Врачи | профиль RU/UZ, фото, длительность сеанса, процедуры и цены, график, отпуска | owner |
| Процедуры | описание RU/UZ, базовая цена, видимость на сайте | owner |
| Касса | оплаты, расходы по категориям | admin (расходы — owner) |
| Отчёты | выручка по дням/врачам/процедурам, загрузка, неявки, источники; CSV | owner |
| Сайт | тексты, контакты, порядок врачей на лендинге | owner |
| Сотрудники | логины, роли, сброс пароля, отключение | owner |
| Журнал | audit_log с фильтрами | owner |
| Настройки | горизонт записи, часы отмены, мин. время, чат уведомлений, напоминания | owner |

Все состояния продуманы: загрузка (скелетоны), пусто (что сделать дальше), ошибка (что случилось и как исправить), конфликт записи (кто и когда занял слот).

## 9. Лендинг: данные

- Врачи, процедуры, цены, контакты — из базы, рендер на сервере (RSC), ревалидация по тегу при сохранении в админке.
- «Ближайшее свободное время» у врача — `GET /api/public/slots?doctor=<slug>` с кешем 60 с.
- Без JS всё содержимое и кнопки записи видны и работают (ссылки в Telegram).
- Демо на GitHub Pages: статический экспорт только лендинга на снимке seed-данных (`STATIC_DEMO=1`); админка и бот — только на Vercel.

## 10. Переменные окружения (`.env.example`)

```
DATABASE_URL=postgres://am:am@localhost:5434/alexander_med
TELEGRAM_BOT_TOKEN=
TELEGRAM_WEBHOOK_SECRET=
TELEGRAM_BOT_USERNAME=
CLINIC_CHAT_ID=
ADMIN_PATH=ofis-local
SESSION_SECRET=
CRON_SECRET=
PUBLIC_SITE_URL=http://localhost:5270
```

## 11. Локальная разработка

```bash
docker compose up -d          # Postgres 17 на 5434 (Colima)
pnpm db:migrate && pnpm db:seed
pnpm dev                      # Next на 5270
pnpm bot:dev                  # бот в режиме polling (отдельный тестовый бот)
```

Запись `alexander-med` в `.claude/launch.json` меняется с `node server.mjs` на `pnpm dev`.

## 12. Деплой

1. Neon: проект в регионе ближе всего к Ташкенту (AWS eu-central-1, Франкфурт), ветки `main` и `dev`; `btree_gist`; миграции `pnpm db:migrate` с прод-URL.
2. Vercel: `DATABASE_URL` (pooled), токены бота, `ADMIN_PATH`, секреты — Sensitive, Production + Preview. Функции — регион `fra1` рядом с базой.
3. `pnpm bot:webhook` регистрирует вебхук на боевой адрес.
4. Напоминания: Vercel Cron `*/15 * * * *` (Pro) или GitHub Actions по расписанию, вызывающий `/api/cron/reminders` с `Authorization: Bearer $CRON_SECRET`.
5. Push в `main` публикует сайт; ветки и PR не используем.

## 13. Тесты и проверки

- Unit: `slots.ts` — сетка, перерыв, исключения, разные длительности, граница горизонта, переход суток, пример 10:00 → 11:00.
- Интеграция (настоящий Postgres): 20 параллельных попыток записаться на один слот — ровно одна успешна; перенос на занятое время отклоняется; отменённая запись освобождает слот.
- Бот: обработчики шагов тестируются с подменённым API Telegram.
- E2E (Playwright): вход в админку, блок после 5 ошибок, 404 на `/admin`, создание записи, конфликт, оплата, отчёт.
- `pnpm check`: tsc, eslint, словари RU/UZ без пропусков.
- Перед сдачей — чек-лист из CLAUDE.md (impeccable, web-design-guidelines, break-ui, 375/320 px, accessibility-review).
