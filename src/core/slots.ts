// Расчёт свободных окон врача на один день (SPEC §5).
// Чистая функция: все данные приходят аргументами, время — в минутах от полуночи по Ташкенту.

export type DaySchedule = {
  start: number; // начало работы, мин
  end: number; // конец работы, мин
  breakStart?: number;
  breakEnd?: number;
};

export type Interval = { start: number; end: number };

export type SlotQuery = {
  schedule: DaySchedule | null; // null — выходной
  sessionMinutes: number;
  booked: Interval[]; // записи врача на этот день, кроме отменённых
  nowMinutes?: number; // текущее время, если день — сегодня
  leadMinutes?: number; // минимум до начала записи
};

const overlaps = (a: Interval, b: Interval) => a.start < b.end && b.start < a.end;

/** Сетка слотов без учёта записей: от начала дня шагом длительности сеанса, перерыв перезапускает сетку. */
export function gridSlots(schedule: DaySchedule, sessionMinutes: number): Interval[] {
  if (sessionMinutes <= 0) throw new Error('sessionMinutes must be positive');
  const windows: Interval[] =
    schedule.breakStart != null && schedule.breakEnd != null
      ? [
          { start: schedule.start, end: schedule.breakStart },
          { start: schedule.breakEnd, end: schedule.end },
        ]
      : [{ start: schedule.start, end: schedule.end }];

  const out: Interval[] = [];
  for (const w of windows) {
    for (let t = w.start; t + sessionMinutes <= w.end; t += sessionMinutes) {
      out.push({ start: t, end: t + sessionMinutes });
    }
  }
  return out;
}

/** Свободные слоты: сетка минус пересечения с записями минус прошедшее время. */
export function freeSlots(q: SlotQuery): Interval[] {
  if (!q.schedule) return [];
  const earliest = q.nowMinutes != null ? q.nowMinutes + (q.leadMinutes ?? 60) : -Infinity;
  return gridSlots(q.schedule, q.sessionMinutes).filter(
    (s) => s.start >= earliest && !q.booked.some((b) => overlaps(s, b)),
  );
}

export const toHHMM = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

export const fromHHMM = (s: string) => {
  const [h, m] = s.split(':').map(Number);
  return h * 60 + m;
};
