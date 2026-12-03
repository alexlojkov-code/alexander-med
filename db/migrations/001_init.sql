-- Alexander Med: начальная схема (SPEC.md §4).
-- Время — timestamptz (UTC), показ — Asia/Tashkent. Деньги — целые суммы в сумах.
-- Справочники не удаляются, а архивируются (archived_at), чтобы история записей не ломалась.

CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TYPE admin_role AS ENUM ('owner', 'admin');
CREATE TYPE appointment_status AS ENUM ('booked', 'confirmed', 'arrived', 'completed', 'no_show', 'cancelled');
CREATE TYPE appointment_source AS ENUM ('bot', 'site', 'admin');
CREATE TYPE cancel_actor AS ENUM ('patient', 'admin');
CREATE TYPE payment_method AS ENUM ('cash', 'card', 'click', 'payme', 'transfer');
CREATE TYPE lang AS ENUM ('ru', 'uz');

-- Сотрудники админки
CREATE TABLE admins (
  id            serial PRIMARY KEY,
  login         text NOT NULL UNIQUE CHECK (login ~ '^[a-z0-9._-]{3,32}$'),
  password_hash text NOT NULL,
  full_name     text NOT NULL,
  role          admin_role NOT NULL DEFAULT 'admin',
  is_active     boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now(),
  last_login_at timestamptz
);

CREATE TABLE admin_sessions (
  id         text PRIMARY KEY,            -- случайные 32 байта (base64url), лежат в cookie
  admin_id   integer NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  ip         text,
  user_agent text
);
CREATE INDEX admin_sessions_admin_idx ON admin_sessions (admin_id);

CREATE TABLE login_attempts (
  id         bigserial PRIMARY KEY,
  login      text NOT NULL,
  ip         text NOT NULL,
  success    boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX login_attempts_lookup_idx ON login_attempts (login, ip, created_at DESC);

CREATE TABLE audit_log (
  id         bigserial PRIMARY KEY,
  admin_id   integer REFERENCES admins(id) ON DELETE SET NULL,
  action     text NOT NULL,
  entity     text NOT NULL,
  entity_id  text,
  diff       jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_log_created_idx ON audit_log (created_at DESC);

-- Справочники
CREATE TABLE doctors (
  id               serial PRIMARY KEY,
  slug             text NOT NULL UNIQUE,
  full_name        text NOT NULL,
  specialty        text NOT NULL,
  bio              text NOT NULL DEFAULT '',
  experience_years integer NOT NULL DEFAULT 0 CHECK (experience_years BETWEEN 0 AND 70),
  photo_url        text,
  session_minutes  integer NOT NULL CHECK (session_minutes BETWEEN 10 AND 240),
  sort             integer NOT NULL DEFAULT 0,
  is_public        boolean NOT NULL DEFAULT true,
  archived_at      timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE procedures (
  id          serial PRIMARY KEY,
  slug        text NOT NULL UNIQUE,
  name        text NOT NULL,
  direction   text NOT NULL,
  description text NOT NULL DEFAULT '',
  price_uzs   integer NOT NULL CHECK (price_uzs >= 0),
  sort        integer NOT NULL DEFAULT 0,
  is_public   boolean NOT NULL DEFAULT true,
  archived_at timestamptz
);

CREATE TABLE doctor_procedures (
  doctor_id    integer NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  procedure_id integer NOT NULL REFERENCES procedures(id) ON DELETE CASCADE,
  price_uzs    integer CHECK (price_uzs >= 0),   -- своя цена врача; NULL — базовая цена процедуры
  PRIMARY KEY (doctor_id, procedure_id)
);

-- График: по дням недели (1 — понедельник … 7 — воскресенье), время местное (Ташкент).
CREATE TABLE schedules (
  id          serial PRIMARY KEY,
  doctor_id   integer NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  weekday     smallint NOT NULL CHECK (weekday BETWEEN 1 AND 7),
  start_time  time NOT NULL,
  end_time    time NOT NULL,
  break_start time,
  break_end   time,
  UNIQUE (doctor_id, weekday),
  CHECK (end_time > start_time),
  CHECK ((break_start IS NULL) = (break_end IS NULL)),
  CHECK (break_start IS NULL OR (break_start >= start_time AND break_end <= end_time AND break_end > break_start))
);

CREATE TABLE schedule_exceptions (
  id         serial PRIMARY KEY,
  doctor_id  integer NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  date       date NOT NULL,
  day_off    boolean NOT NULL DEFAULT true,     -- false — особые часы на этот день
  start_time time,
  end_time   time,
  note       text NOT NULL DEFAULT '',
  UNIQUE (doctor_id, date),
  CHECK (day_off OR (start_time IS NOT NULL AND end_time IS NOT NULL AND end_time > start_time))
);

-- Пациенты и записи
CREATE TABLE patients (
  id          serial PRIMARY KEY,
  full_name   text NOT NULL,
  phone       text NOT NULL UNIQUE CHECK (phone ~ '^\+998[0-9]{9}$'),
  telegram_id bigint UNIQUE,
  lang        lang NOT NULL DEFAULT 'ru',
  birth_date  date,
  notes       text NOT NULL DEFAULT '',
  consent_at  timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX patients_name_idx ON patients (lower(full_name));

CREATE TABLE appointments (
  id                  serial PRIMARY KEY,
  doctor_id           integer NOT NULL REFERENCES doctors(id),
  procedure_id        integer NOT NULL REFERENCES procedures(id),
  patient_id          integer NOT NULL REFERENCES patients(id),
  starts_at           timestamptz NOT NULL,
  ends_at             timestamptz NOT NULL,
  status              appointment_status NOT NULL DEFAULT 'booked',
  source              appointment_source NOT NULL,
  price_uzs           integer NOT NULL CHECK (price_uzs >= 0),
  cancel_reason       text,
  cancelled_by        cancel_actor,
  reminded_24h_at     timestamptz,
  reminded_2h_at      timestamptz,
  created_by_admin_id integer REFERENCES admins(id) ON DELETE SET NULL,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at),
  -- Главное правило системы: у одного врача не может быть двух активных записей, пересекающихся по времени.
  CONSTRAINT no_double_booking EXCLUDE USING gist (
    doctor_id WITH =,
    tstzrange(starts_at, ends_at, '[)') WITH &&
  ) WHERE (status <> 'cancelled')
);
CREATE INDEX appointments_doctor_time_idx ON appointments (doctor_id, starts_at);
CREATE INDEX appointments_patient_idx ON appointments (patient_id, starts_at DESC);
CREATE INDEX appointments_starts_idx ON appointments (starts_at);

-- Деньги
CREATE TABLE payments (
  id             serial PRIMARY KEY,
  appointment_id integer REFERENCES appointments(id) ON DELETE SET NULL,
  patient_id     integer NOT NULL REFERENCES patients(id),
  amount_uzs     integer NOT NULL CHECK (amount_uzs > 0),
  method         payment_method NOT NULL,
  paid_at        timestamptz NOT NULL DEFAULT now(),
  admin_id       integer REFERENCES admins(id) ON DELETE SET NULL,
  note           text NOT NULL DEFAULT ''
);
CREATE INDEX payments_paid_idx ON payments (paid_at DESC);

CREATE TABLE expense_categories (
  id   serial PRIMARY KEY,
  name text NOT NULL UNIQUE
);

CREATE TABLE expenses (
  id          serial PRIMARY KEY,
  category_id integer NOT NULL REFERENCES expense_categories(id),
  amount_uzs  integer NOT NULL CHECK (amount_uzs > 0),
  spent_at    date NOT NULL DEFAULT current_date,
  note        text NOT NULL DEFAULT '',
  admin_id    integer REFERENCES admins(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Бот и настройки
CREATE TABLE bot_sessions (
  telegram_id bigint PRIMARY KEY,
  state       jsonb NOT NULL DEFAULT '{}',
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE settings (
  key   text PRIMARY KEY,
  value jsonb NOT NULL
);
INSERT INTO settings (key, value) VALUES
  ('booking_horizon_days', '14'),
  ('min_lead_minutes', '60'),
  ('cancel_hours_before', '3');
