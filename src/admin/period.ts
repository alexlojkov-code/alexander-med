// Период для кассы и отчётов: ?from=2026-12-01&to=2026-12-31 (включительно), по умолчанию — текущий месяц.
import { addDays, isDateKey, toInstant, todayKey } from '@/core/time';

export function period(fromRaw: string, toRaw: string) {
  const today = todayKey();
  const monthStart = `${today.slice(0, 8)}01`;
  let from = isDateKey(fromRaw) ? fromRaw : monthStart;
  let to = isDateKey(toRaw) ? toRaw : addDays(addDays(`${today.slice(0, 7)}-28`, 4).slice(0, 8) + '01', -1);
  if (to < from) [from, to] = [to, from];
  return { from, to, fromAt: toInstant(from, 0), toAt: toInstant(addDays(to, 1), 0), query: `from=${from}&to=${to}` };
}
