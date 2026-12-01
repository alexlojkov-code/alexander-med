'use client';
// Первый экран по референсу: заголовок по центру, матовая панель с огромными цифрами ближайшего
// свободного времени, плавающие карточки и круглые значки, строка записи с синей кнопкой.
import { useEffect, useMemo, useRef, useState } from 'react';
import { gsap, SplitText, useGSAP, isFinePointer, isReducedMotion, READY_EVENT } from '@/lib/gsap';
import { nearestOpenDay, type DaySlots } from '@/data/clinic';
import { toHHMM } from '@/core/slots';
import { BookLink } from './Book';
import { Icon } from './Icon';
import { LogoMark } from './Logo';

// «Кардиолог» → «кардиолог», но «ЛОР-врач» остаётся как есть.
const lowerFirst = (s: string) => (/^[А-ЯЁ][а-яё]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
const initials = (name: string) => name.split(' ').map((p) => p[0]).join('');

export default function Hero() {
  const root = useRef<HTMLElement>(null);
  const [day, setDay] = useState<DaySlots | null>(null);
  const [doctorSlug, setDoctorSlug] = useState('');
  const [time, setTime] = useState('');

  useEffect(() => {
    const d = nearestOpenDay();
    setDay(d);
    const best = d.byDoctor
      .filter((x) => x.free.length)
      .sort((a, b) => a.free[0].start - b.free[0].start)[0];
    if (best) {
      setDoctorSlug(best.doctor.slug);
      setTime(toHHMM(best.free[0].start));
    }
  }, []);

  const current = useMemo(() => day?.byDoctor.find((x) => x.doctor.slug === doctorSlug), [day, doctorSlug]);
  const freeTimes = current?.free.map((s) => toHHMM(s.start)) ?? [];
  const nearestTime = freeTimes[0] ?? '09:00';
  const dayWord = day ? day.label.split(',')[0] : '';
  const freeTotal = day?.byDoctor.reduce((n, x) => n + x.free.length, 0) ?? 0;

  useGSAP(
    (_, contextSafe) => {
      if (isReducedMotion()) return;
      const title = SplitText.create('.hero__title', { type: 'words', mask: 'words' });
      gsap.set(title.words, { yPercent: 110 });
      gsap.set('.hero__digit', { yPercent: 105 });
      gsap.set('.hero__fade', { autoAlpha: 0, y: 14 });
      gsap.set('.hero__panel', { autoAlpha: 0, y: 70, scale: 0.94 });
      gsap.set('.hero__float', { autoAlpha: 0, scale: 0.85 });

      const play = contextSafe!(() => {
        const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
        tl.to(title.words, { yPercent: 0, duration: 1.1, stagger: 0.05 })
          .to('.hero__fade', { autoAlpha: 1, y: 0, duration: 0.8, stagger: 0.08, ease: 'power3.out' }, 0.3)
          .to('.hero__panel', { autoAlpha: 1, y: 0, scale: 1, duration: 1.4 }, 0.35)
          .to('.hero__digit', { yPercent: 0, duration: 1.2, stagger: 0.06 }, 0.7)
          .to('.hero__float', { autoAlpha: 1, scale: 1, duration: 0.9, stagger: 0.07, ease: 'back.out(1.6)' }, 1);
      });
      if (document.documentElement.classList.contains('is-ready')) play();
      else window.addEventListener(READY_EVENT, play, { once: true });

      // Панель уходит при скролле чуть медленнее страницы.
      gsap.to('.hero__stage', {
        yPercent: -8,
        ease: 'none',
        scrollTrigger: { trigger: root.current, start: 'top top', end: 'bottom top', scrub: true, refreshPriority: 3 },
      });

      // 3D-наклон панели и параллакс плавающих элементов за курсором (только мышь).
      let move: ((e: PointerEvent) => void) | null = null;
      if (isFinePointer()) {
        const panel = root.current!.querySelector<HTMLElement>('.hero__panel')!;
        const rx = gsap.quickTo(panel, 'rotationX', { duration: 0.8, ease: 'power3.out' });
        const ry = gsap.quickTo(panel, 'rotationY', { duration: 0.8, ease: 'power3.out' });
        const floats = gsap.utils.toArray<HTMLElement>('.hero__depth').map((el) => ({
          d: Number(el.dataset.depth ?? 1),
          x: gsap.quickTo(el, 'x', { duration: 1, ease: 'power3.out' }),
          y: gsap.quickTo(el, 'y', { duration: 1, ease: 'power3.out' }),
        }));
        move = contextSafe!((e: PointerEvent) => {
          const nx = e.clientX / innerWidth - 0.5;
          const ny = e.clientY / innerHeight - 0.5;
          rx(-ny * 6);
          ry(nx * 8);
          floats.forEach((f) => {
            f.x(nx * 36 * f.d);
            f.y(ny * 28 * f.d);
          });
        }) as (e: PointerEvent) => void;
        addEventListener('pointermove', move, { passive: true });
      }
      return () => {
        if (move) removeEventListener('pointermove', move);
        window.removeEventListener(READY_EVENT, play);
      };
    },
    { scope: root },
  );

  return (
    <section ref={root} className="hero" id="top" data-theme="morning">
      <div className="hero__intro">
        <h1 className="hero__title">Врач примет вас в назначенный час</h1>
        <p className="hero__sub hero__fade">
          Клиника Alexander Med в Юнусабаде. Шесть врачей, свободное время видно прямо здесь, запись в Telegram — за
          минуту.
        </p>
        <div className="hero__fade">
          <BookLink className="slot-btn slot-btn--dark">Записаться на приём</BookLink>
        </div>
      </div>

      <div className="hero__stage">
        <span className="hero__chip liquid hero__float hero__depth hero__chip--a" data-liquid="1" data-depth="1.4" aria-hidden="true">
          <Icon name="heart" />
        </span>
        <span className="hero__chip liquid hero__float hero__depth hero__chip--b" data-liquid="1" data-depth="2" aria-hidden="true">
          <span className="hero__avatar">{current ? initials(current.doctor.name) : 'AM'}</span>
        </span>
        <span className="hero__chip liquid hero__float hero__depth hero__chip--c" data-liquid="1" data-depth="1.1" aria-hidden="true">
          <Icon name="shield" />
        </span>
        <span className="hero__chip liquid hero__float hero__depth hero__chip--d" data-liquid="1" data-depth="1.7" aria-hidden="true">
          <Icon name="clock" />
        </span>
        <span className="hero__chip liquid hero__float hero__depth hero__chip--e" data-liquid="1" data-depth="0.8" aria-hidden="true">
          <Icon name="calendar" />
        </span>

        <div className="hero__panel liquid" data-liquid="2" data-liquid-blur="5">
          <div className="panel__bar">
            <span className="panel__brand">
              <LogoMark size={26} />
              Alexander Med
            </span>
            <span className="panel__tabs" aria-hidden="true">
              <span>Кардиология</span>
              <span>ЛОР</span>
              <span>Гинекология</span>
              <span>Неврология</span>
            </span>
            <BookLink className="slot-btn slot-btn--free panel__cta" doctor={current?.doctor.name} time={nearestTime}>
              На {nearestTime}
            </BookLink>
          </div>

          <p className="panel__label">Ближайшее свободное время{dayWord ? `, ${dayWord.toLowerCase()}` : ''}</p>
          <p className="hero__time num" aria-label={`Ближайшее свободное время ${nearestTime}`}>
            {nearestTime.split('').map((c, i) => (
              <span key={i} className="hero__digit-mask" aria-hidden="true">
                <span className={`hero__digit${c === ':' ? ' hero__digit--colon' : ''}`}>{c}</span>
              </span>
            ))}
          </p>

          <div className="hero__card hero__card--doctor liquid hero__float hero__depth" data-liquid="1" data-liquid-blur="8" data-depth="0.6">
            <span className="hero__avatar hero__avatar--lg">{current ? initials(current.doctor.name) : 'AM'}</span>
            <span>
              <span className="hero__card-title">{current?.doctor.name ?? 'Врачи клиники'}</span>
              <span className="hero__card-text">
                {current
                  ? `${lowerFirst(current.doctor.specialty)}, приём ${current.doctor.sessionMinutes} мин`
                  : 'шесть направлений'}
              </span>
            </span>
          </div>

          <div className="hero__card hero__card--dark liquid liquid--dark hero__float hero__depth" data-liquid="1" data-liquid-blur="8" data-depth="0.9">
            <span className="hero__card-title">Свободно {dayWord.toLowerCase()}</span>
            <span className="hero__card-big num">{freeTotal}</span>
            <span className="hero__card-text">окон у шести врачей</span>
          </div>

          <div className="hero__card hero__card--note liquid hero__float hero__depth" data-liquid="1" data-liquid-blur="8" data-depth="0.5">
            <span className="hero__card-title">Без очереди</span>
            <span className="hero__card-text">
              Следующий пациент записан только после окончания вашего приёма — время закреплено за вами.
            </span>
          </div>

          <form
            className="hero__book liquid liquid--solid hero__float"
            data-liquid="1"
            data-liquid-blur="10"
            onSubmit={(e) => {
              e.preventDefault();
              window.dispatchEvent(
                new CustomEvent('am:book', { detail: { doctor: current?.doctor.name, time: time || nearestTime } }),
              );
            }}
          >
            <label className="hero__field">
              <span className="visually-hidden">Врач</span>
              <Icon name="heart" />
              <select
                value={doctorSlug}
                onChange={(e) => {
                  setDoctorSlug(e.target.value);
                  const d = day?.byDoctor.find((x) => x.doctor.slug === e.target.value);
                  setTime(d?.free[0] ? toHHMM(d.free[0].start) : '');
                }}
              >
                {day?.byDoctor.map((x) => (
                  <option key={x.doctor.slug} value={x.doctor.slug}>
                    {x.doctor.name}, {lowerFirst(x.doctor.specialty)}
                  </option>
                ))}
              </select>
            </label>
            <span className="hero__book-line" aria-hidden="true" />
            <label className="hero__field hero__field--time">
              <span className="visually-hidden">Время</span>
              <Icon name="clock" />
              <select value={time} onChange={(e) => setTime(e.target.value)} disabled={!freeTimes.length}>
                {freeTimes.length ? (
                  freeTimes.map((t) => (
                    <option key={t} value={t}>
                      {dayWord} {t}
                    </option>
                  ))
                ) : (
                  <option value="">Нет свободного времени</option>
                )}
              </select>
            </label>
            <button type="submit" className="hero__go" aria-label="Записаться" data-cursor="Записаться">
              <Icon name="arrow" />
            </button>
          </form>
        </div>

      </div>
    </section>
  );
}
