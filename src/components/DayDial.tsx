'use client';
// «Циферблат дня»: секция закрепляется, скролл прокручивает часы, справа — что происходит у врачей в этот час.
import { useEffect, useRef, useState } from 'react';
import { gsap, ScrollTrigger, useGSAP, isReducedMotion } from '@/lib/gsap';
import { doctors, nearestOpenDay, scheduleFor, type Doctor } from '@/data/clinic';
import { gridSlots, toHHMM } from '@/core/slots';
import { BookLink } from './Book';

type Cell =
  | { kind: 'slots'; items: { time: string; free: boolean }[] }
  | { kind: 'busy' } // идёт приём, начатый раньше
  | { kind: 'break' }
  | { kind: 'off' };

type Row = { doctor: Doctor; cell: Cell };
type DayData = { label: string; hours: number[]; rows: Row[][]; freeTotal: number };

function buildDay(): DayData {
  const day = nearestOpenDay();
  const weekday = ((new Date(`${day.dateKey}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;
  const hours = weekday === 6 ? [9, 10, 11, 12, 13] : [9, 10, 11, 12, 13, 14, 15, 16, 17];
  let freeTotal = 0;

  const perDoctor = doctors.map((doctor) => {
    const schedule = scheduleFor(doctor, weekday);
    const grid = schedule ? gridSlots(schedule, doctor.sessionMinutes) : [];
    const free = new Set(
      day.byDoctor.find((d) => d.doctor.slug === doctor.slug)?.free.map((s) => s.start) ?? [],
    );
    freeTotal += free.size;
    return { doctor, schedule, grid, free };
  });

  const rows = hours.map((h) =>
    perDoctor.map(({ doctor, schedule, grid, free }): Row => {
      const from = h * 60;
      const to = from + 60;
      if (!schedule || from >= schedule.end || to <= schedule.start) return { doctor, cell: { kind: 'off' } };
      if (schedule.breakStart != null && from >= schedule.breakStart && to <= (schedule.breakEnd ?? 0))
        return { doctor, cell: { kind: 'break' } };
      const items = grid
        .filter((s) => s.start >= from && s.start < to)
        .map((s) => ({ time: toHHMM(s.start), free: free.has(s.start) }));
      return { doctor, cell: items.length ? { kind: 'slots', items } : { kind: 'busy' } };
    }),
  );
  return { label: day.label, hours, rows, freeTotal };
}

function HourRows({ rows }: { rows: Row[] }) {
  return (
    <ul className="dial__rows">
      {rows.map(({ doctor, cell }) => (
        <li key={doctor.slug} className="dial__row">
          <span className="dial__who">
            <span className="dial__name">{doctor.name}</span>
            <span className="dial__spec">{doctor.specialty}</span>
          </span>
          <span className="dial__cell">
            {cell.kind === 'off' && <span className="dial__note">не принимает</span>}
            {cell.kind === 'break' && <span className="dial__note">перерыв</span>}
            {cell.kind === 'busy' && <span className="dial__note">идёт приём</span>}
            {cell.kind === 'slots' &&
              cell.items.map((s) =>
                s.free ? (
                  <BookLink
                    key={s.time}
                    doctor={doctor.name}
                    time={s.time}
                    className="dial__slot dial__slot--free num"
                    cursor={`Записаться на ${s.time}`}
                  >
                    {s.time}
                    <span className="visually-hidden">, записаться к врачу {doctor.name}</span>
                  </BookLink>
                ) : (
                  <span key={s.time} className="dial__slot dial__slot--taken num">
                    {s.time}
                    <span className="visually-hidden">, занято</span>
                  </span>
                ),
              )}
          </span>
        </li>
      ))}
    </ul>
  );
}

export default function DayDial() {
  const root = useRef<HTMLElement>(null);
  const [data, setData] = useState<DayData | null>(null);
  const [active, setActive] = useState(0);

  useEffect(() => setData(buildDay()), []);

  useGSAP(
    () => {
      if (!data || isReducedMotion()) return;
      const mm = gsap.matchMedia();
      mm.add('(min-width: 900px)', () => {
        const n = data.hours.length;
        const strip = root.current!.querySelector<HTMLElement>('.dial__strip')!;
        const step = () => strip.children[0].getBoundingClientRect().height;
        gsap.to(strip, {
          y: () => -(n - 1) * step(),
          ease: 'none',
          scrollTrigger: {
            trigger: '.dial__stage',
            pin: true,
            start: 'top top',
            end: () => `+=${(n - 1) * innerHeight * 0.42}`,
            scrub: 0.6,
            snap: { snapTo: 1 / (n - 1), duration: { min: 0.15, max: 0.45 }, ease: 'power2.out' },
            invalidateOnRefresh: true,
            refreshPriority: 2,
            onUpdate: (self) => setActive(Math.round(self.progress * (n - 1))),
          },
        });
      });
      ScrollTrigger.refresh();
      return () => mm.revert();
    },
    { scope: root, dependencies: [data], revertOnUpdate: true },
  );

  return (
    <section ref={root} className="dial" id="vremya" data-theme="morning" aria-labelledby="dial-title">
      <div className="dial__intro section">
        <h2 id="dial-title" className="section-title">
          Свободное время по часам
        </h2>
        <p className="lead">
          {data
            ? `${data.label}: ${data.freeTotal} свободных окон у шести врачей. Длительность приёма у каждого своя — от 30 минут у ЛОР-врача до полутора часов у реабилитолога.`
            : 'Расписание всех врачей на ближайший рабочий день.'}
        </p>
      </div>

      {data && (
        <>
          <div className="dial__stage">
            <div className="dial__clock">
              <div className="dial__window" aria-hidden="true">
                <div className="dial__strip num">
                  {data.hours.map((h, i) => (
                    <div key={h} className={`dial__hour${i === active ? ' is-active' : ''}`}>
                      {String(h).padStart(2, '0')}
                      <span className="dial__mins">:00</span>
                    </div>
                  ))}
                </div>
              </div>
              <p className="dial__day">{data.label}</p>
            </div>
            <div className="dial__panel liquid" data-liquid="2" data-liquid-blur="8" key={active}>
              <h3 className="visually-hidden">{String(data.hours[active]).padStart(2, '0')}:00</h3>
              <HourRows rows={data.rows[active]} />
            </div>
          </div>

          {/* Полный список для телефонов, клавиатуры и экранных дикторов. */}
          <ol className="dial__list" aria-label={`Расписание: ${data.label}`}>
            {data.hours.map((h, i) => (
              <li key={h} className="dial__list-hour liquid liquid--solid">
                <h3 className="dial__list-time num">{String(h).padStart(2, '0')}:00</h3>
                <HourRows rows={data.rows[i]} />
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
