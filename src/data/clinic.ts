// Демо-данные клиники для прототипа лендинга. На этапе 1 их заменит seed базы данных,
// а на лендинге — запросы к БД. Клиника тестовая, имена и контакты вымышленные.
import { type DaySchedule, type Interval, freeSlots, fromHHMM as t } from '@/core/slots';

export type Doctor = {
  slug: string;
  name: string;
  specialty: string;
  experience: number;
  sessionMinutes: number;
  bio: string;
  procedures: string[]; // slug процедур
};

export type Procedure = { slug: string; name: string; direction: string; price: number };

export const clinic = {
  name: 'Alexander Med',
  district: 'Юнусабад',
  address: 'Ташкент, Юнусабадский район, квартал 4',
  landmark: 'пять минут пешком от метро «Юнусабад»',
  phone: '+998 71 000-00-00',
  hours: [
    ['Понедельник — пятница', '09:00–18:00'],
    ['Суббота', '09:00–14:00'],
    ['Воскресенье', 'выходной'],
  ] as const,
};

export const procedures: Procedure[] = [
  { slug: 'kardio-konsult', name: 'Консультация кардиолога', direction: 'Сердце и сосуды', price: 250_000 },
  { slug: 'ekg', name: 'ЭКГ с расшифровкой', direction: 'Сердце и сосуды', price: 120_000 },
  { slug: 'eho', name: 'Эхокардиография', direction: 'Сердце и сосуды', price: 350_000 },
  { slug: 'lor-konsult', name: 'Приём ЛОР-врача', direction: 'Ухо, горло, нос', price: 200_000 },
  { slug: 'mindaliny', name: 'Промывание миндалин', direction: 'Ухо, горло, нос', price: 150_000 },
  { slug: 'gin-konsult', name: 'Приём гинеколога', direction: 'Женское здоровье', price: 250_000 },
  { slug: 'uzi-mt', name: 'УЗИ органов малого таза', direction: 'Женское здоровье', price: 220_000 },
  { slug: 'nevro-konsult', name: 'Приём невролога', direction: 'Нервная система', price: 250_000 },
  { slug: 'derm-konsult', name: 'Приём дерматолога', direction: 'Кожа', price: 220_000 },
  { slug: 'dermatoskopiya', name: 'Дерматоскопия родинок', direction: 'Кожа', price: 180_000 },
  { slug: 'reabilitaciya', name: 'Сеанс реабилитации', direction: 'Восстановление', price: 300_000 },
  { slug: 'lfk', name: 'Лечебная физкультура с врачом', direction: 'Восстановление', price: 200_000 },
];

export const doctors: Doctor[] = [
  {
    slug: 'karimova', name: 'Дилноза Каримова', specialty: 'Кардиолог', experience: 18, sessionMinutes: 60,
    bio: 'Ведёт пациентов с гипертонией и нарушениями ритма. На первом приёме подробно разбирает прошлые обследования, поэтому приём длится час.',
    procedures: ['kardio-konsult', 'ekg', 'eho'],
  },
  {
    slug: 'ahmedov', name: 'Рустам Ахмедов', specialty: 'ЛОР-врач', experience: 12, sessionMinutes: 30,
    bio: 'Лечит хронические тонзиллиты и синуситы у взрослых и детей с семи лет. Осмотр с эндоскопом входит в приём.',
    procedures: ['lor-konsult', 'mindaliny'],
  },
  {
    slug: 'yusupova', name: 'Нигора Юсупова', specialty: 'Гинеколог', experience: 15, sessionMinutes: 45,
    bio: 'Ведёт плановые осмотры и планирование беременности. УЗИ делает сама на том же приёме.',
    procedures: ['gin-konsult', 'uzi-mt'],
  },
  {
    slug: 'rasulov', name: 'Тимур Расулов', specialty: 'Невролог', experience: 9, sessionMinutes: 60,
    bio: 'Головные боли, боли в спине, нарушения сна. Составляет план лечения и при необходимости передаёт пациента реабилитологу клиники.',
    procedures: ['nevro-konsult'],
  },
  {
    slug: 'saidova', name: 'Камола Саидова', specialty: 'Дерматолог', experience: 7, sessionMinutes: 40,
    bio: 'Проверяет родинки дерматоскопом, лечит акне и аллергические высыпания. Фотографии родинок хранит для сравнения на следующем визите.',
    procedures: ['derm-konsult', 'dermatoskopiya'],
  },
  {
    slug: 'hamidov', name: 'Азиз Хамидов', specialty: 'Реабилитолог', experience: 11, sessionMinutes: 90,
    bio: 'Восстановление после травм и операций на суставах. Сеанс полтора часа: упражнения, массаж и домашнее задание.',
    procedures: ['reabilitaciya', 'lfk'],
  },
];

const weekday: DaySchedule = { start: t('09:00'), end: t('18:00'), breakStart: t('13:00'), breakEnd: t('14:00') };
const saturday: DaySchedule = { start: t('09:00'), end: t('14:00') };

/** График по дню недели: 1 — понедельник … 7 — воскресенье. */
export function scheduleFor(_doctor: Doctor, isoWeekday: number): DaySchedule | null {
  if (isoWeekday === 7) return null;
  return isoWeekday === 6 ? saturday : weekday;
}

// Детерминированные «занятые» записи: одинаковые на сервере и в браузере для одного дня.
function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967295;
}

export function bookedFor(doctor: Doctor, dateKey: string, schedule: DaySchedule | null): Interval[] {
  if (!schedule) return [];
  const out: Interval[] = [];
  for (let m = schedule.start; m + doctor.sessionMinutes <= schedule.end; m += doctor.sessionMinutes) {
    if (hash(`${doctor.slug}:${dateKey}:${m}`) < 0.45) out.push({ start: m, end: m + doctor.sessionMinutes });
  }
  return out;
}

/** Текущие дата и время в Ташкенте. */
export function tashkentNow(d = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Tashkent', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hour12: false, weekday: 'short',
    }).formatToParts(d).map((p) => [p.type, p.value]),
  );
  const wd = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(parts.weekday) + 1;
  return {
    dateKey: `${parts.year}-${parts.month}-${parts.day}`,
    weekday: wd,
    minutes: (Number(parts.hour) % 24) * 60 + Number(parts.minute),
  };
}

function shiftDay(dateKey: string, days: number) {
  const d = new Date(`${dateKey}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return { dateKey: d.toISOString().slice(0, 10), weekday: ((d.getUTCDay() + 6) % 7) + 1 };
}

export type DaySlots = {
  dateKey: string;
  label: string; // «Сегодня, 1 декабря»
  byDoctor: { doctor: Doctor; free: Interval[] }[];
};

const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const WEEKDAYS = ['понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота', 'воскресенье'];

/** Ближайший день, в котором ещё есть свободные окна (сегодня, завтра…). */
export function nearestOpenDay(now = tashkentNow()): DaySlots {
  for (let i = 0; i < 7; i++) {
    const day = i === 0 ? { dateKey: now.dateKey, weekday: now.weekday } : shiftDay(now.dateKey, i);
    const byDoctor = doctors.map((doctor) => {
      const schedule = scheduleFor(doctor, day.weekday);
      return {
        doctor,
        free: freeSlots({
          schedule,
          sessionMinutes: doctor.sessionMinutes,
          booked: bookedFor(doctor, day.dateKey, schedule),
          nowMinutes: i === 0 ? now.minutes : undefined,
          leadMinutes: 60,
        }),
      };
    });
    if (byDoctor.some((d) => d.free.length)) {
      const [, mm, dd] = day.dateKey.split('-').map(Number);
      const prefix = i === 0 ? 'Сегодня' : i === 1 ? 'Завтра' : WEEKDAYS[day.weekday - 1].replace(/^./, (c) => c.toUpperCase());
      return { dateKey: day.dateKey, label: `${prefix}, ${dd} ${MONTHS[mm - 1]}`, byDoctor };
    }
  }
  return { dateKey: now.dateKey, label: 'На этой неделе', byDoctor: doctors.map((doctor) => ({ doctor, free: [] })) };
}

export const formatPrice = (n: number) => `${n.toLocaleString('ru-RU').replace(/ /g, ' ')} сум`;
