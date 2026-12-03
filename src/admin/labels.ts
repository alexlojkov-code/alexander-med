// Единые слова админки: один и тот же статус везде называется одинаково.
export const STATUS_LABEL: Record<string, string> = {
  booked: 'Записан',
  confirmed: 'Подтвердил',
  arrived: 'Пришёл',
  completed: 'Приём завершён',
  no_show: 'Не пришёл',
  cancelled: 'Отменена',
};

export const METHOD_LABEL: Record<string, string> = {
  cash: 'Наличные',
  card: 'Карта',
  click: 'Click',
  payme: 'Payme',
  transfer: 'Перевод',
};

export const SOURCE_LABEL: Record<string, string> = {
  bot: 'Telegram-бот',
  site: 'Сайт',
  admin: 'Регистратура',
};

export const ROLE_LABEL: Record<string, string> = { owner: 'Владелец', admin: 'Администратор' };

export const WEEKDAY_LABEL = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];

export const money = (n: number | null | undefined) => `${Math.round(n ?? 0).toLocaleString('ru-RU').replace(/ /g, ' ')} сум`;

export const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** «+998 90 123-45-67». */
export function phoneView(p: string) {
  const d = p.replace(/\D/g, '').slice(-9);
  return d.length === 9 ? `+998 ${d.slice(0, 2)} ${d.slice(2, 5)}-${d.slice(5, 7)}-${d.slice(7)}` : p;
}

/** «Кардиолог» → «кардиолог», но аббревиатуры («ЛОР-врач», «УЗИ-диагност») остаются как есть. */
export const lowerFirst = (s: string) => (/^[А-ЯЁA-Z][а-яёa-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
