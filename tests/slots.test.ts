import { describe, expect, it } from 'vitest';
import { freeSlots, fromHHMM as t, gridSlots, toHHMM } from '../src/core/slots';

const day = { start: t('09:00'), end: t('18:00'), breakStart: t('13:00'), breakEnd: t('14:00') };
const starts = (xs: { start: number }[]) => xs.map((x) => toHHMM(x.start));

describe('слоты', () => {
  it('пример из ТЗ: занято 10:00 при сеансе 60 мин → следующее окно 11:00', () => {
    const free = freeSlots({ schedule: day, sessionMinutes: 60, booked: [{ start: t('10:00'), end: t('11:00') }] });
    expect(starts(free).slice(0, 3)).toEqual(['09:00', '11:00', '12:00']);
  });

  it('у каждого врача своя длительность сеанса', () => {
    expect(starts(gridSlots(day, 45)).slice(0, 4)).toEqual(['09:00', '09:45', '10:30', '11:15']);
    expect(starts(gridSlots(day, 90))).toEqual(['09:00', '10:30', '14:00', '15:30']);
  });

  it('слот не пересекает перерыв, после перерыва сетка начинается заново', () => {
    expect(starts(gridSlots(day, 40))).toContain('14:00');
    expect(gridSlots(day, 40).every((s) => s.end <= t('13:00') || s.start >= t('14:00'))).toBe(true);
  });

  it('запись вне сетки закрывает оба пересечённых слота', () => {
    const free = freeSlots({ schedule: day, sessionMinutes: 60, booked: [{ start: t('10:30'), end: t('11:30') }] });
    expect(starts(free)).not.toContain('10:00');
    expect(starts(free)).not.toContain('11:00');
  });

  it('прошедшее время и минимальный запас до записи не предлагаются', () => {
    const free = freeSlots({ schedule: day, sessionMinutes: 60, booked: [], nowMinutes: t('10:15'), leadMinutes: 60 });
    expect(starts(free)[0]).toBe('12:00');
  });

  it('выходной — пусто', () => {
    expect(freeSlots({ schedule: null, sessionMinutes: 30, booked: [] })).toEqual([]);
  });
});
