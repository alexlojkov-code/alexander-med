// Время клиники — Ташкент (UTC+5, без перехода на летнее время). В базе всё хранится в UTC.
export const TZ_OFFSET_MIN = 5 * 60;

const shift = (d: Date) => new Date(d.getTime() + TZ_OFFSET_MIN * 60_000);

/** «2026-12-03» — дата по Ташкенту. */
export const dateKeyOf = (d: Date) => shift(d).toISOString().slice(0, 10);

/** Минуты от полуночи по Ташкенту. */
export const minutesOf = (d: Date) => {
  const t = shift(d);
  return t.getUTCHours() * 60 + t.getUTCMinutes();
};

/** Момент времени (UTC) для даты и минут по Ташкенту. */
export function toInstant(dateKey: string, minutes: number) {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 0, minutes) - TZ_OFFSET_MIN * 60_000);
}

/** День недели: 1 — понедельник … 7 — воскресенье. */
export function weekdayOf(dateKey: string) {
  return ((new Date(`${dateKey}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;
}

export function addDays(dateKey: string, days: number) {
  const d = new Date(`${dateKey}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export const todayKey = () => dateKeyOf(new Date());

/** «09:00» или «09:00:00» → минуты. */
export function timeToMinutes(t: string) {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + (m || 0);
}

export const isDateKey = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);

const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const WEEKDAYS = ['понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота', 'воскресенье'];

/** «среда, 3 декабря». */
export function formatDateRu(dateKey: string) {
  const [, m, d] = dateKey.split('-').map(Number);
  return `${WEEKDAYS[weekdayOf(dateKey) - 1]}, ${d} ${MONTHS[m - 1]}`;
}

/** «3 декабря, 14:30» для момента времени. */
export function formatInstantRu(d: Date) {
  const key = dateKeyOf(d);
  const [, m, day] = key.split('-').map(Number);
  const min = minutesOf(d);
  return `${day} ${MONTHS[m - 1]}, ${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
}
