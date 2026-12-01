'use client';
// Первый экран: самое характерное для клиники — ближайшее свободное время, огромными цифрами.
import { useEffect, useRef, useState } from 'react';
import { gsap, SplitText, useGSAP, isReducedMotion, READY_EVENT } from '@/lib/gsap';
import { nearestOpenDay } from '@/data/clinic';
import { toHHMM } from '@/core/slots';
import { BookLink } from './Book';

// «Кардиолог» → «кардиолог», но «ЛОР-врач» остаётся как есть.
const lowerFirst = (s: string) => (/^[А-ЯЁ][а-яё]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

type Nearest = { time: string; doctor: string; specialty: string; day: string };

export default function Hero() {
  const root = useRef<HTMLElement>(null);
  const [nearest, setNearest] = useState<Nearest | null>(null);

  useEffect(() => {
    const day = nearestOpenDay();
    const best = day.byDoctor
      .filter((d) => d.free.length)
      .map((d) => ({ d, first: d.free[0].start }))
      .sort((a, b) => a.first - b.first)[0];
    if (best)
      setNearest({
        time: toHHMM(best.first),
        doctor: best.d.doctor.name,
        specialty: lowerFirst(best.d.doctor.specialty),
        day: day.label.split(',')[0].toLowerCase(),
      });
  }, []);

  useGSAP(
    (_, contextSafe) => {
      if (isReducedMotion()) return;
      const title = SplitText.create('.hero__title', { type: 'words', mask: 'words' });
      gsap.set(title.words, { yPercent: 110 });
      gsap.set('.hero__digit', { yPercent: 105 });
      gsap.set('.hero__reveal', { autoAlpha: 0, y: 16 });

      const play = contextSafe!(() => {
        const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
        tl.to('.hero__digit', { yPercent: 0, duration: 1.3, stagger: 0.06 })
          .to(title.words, { yPercent: 0, duration: 1.1, stagger: 0.035 }, 0.25)
          .to('.hero__reveal', { autoAlpha: 1, y: 0, duration: 0.8, stagger: 0.08, ease: 'power3.out' }, 0.6);
      });
      if (document.documentElement.classList.contains('is-ready')) play();
      else window.addEventListener(READY_EVENT, play, { once: true });

      // Цифры уходят вверх медленнее страницы — лёгкий параллакс.
      gsap.to('.hero__time', {
        yPercent: -18,
        ease: 'none',
        scrollTrigger: { trigger: root.current, start: 'top top', end: 'bottom top', scrub: true, refreshPriority: 3 },
      });
      return () => window.removeEventListener(READY_EVENT, play);
    },
    { scope: root },
  );

  const time = nearest?.time ?? '09:00';

  return (
    <section ref={root} className="hero" id="top" data-theme="morning">
      <div className="hero__meta hero__reveal">
        {nearest ? `Ближайшее свободное время, ${nearest.day}` : 'Приём с 09:00 по будням и субботам'}
      </div>

      <p className="hero__time num" aria-label={nearest ? `Ближайшее свободное время ${time}` : undefined}>
        {time.split('').map((c, i) => (
          <span key={i} className="hero__digit-mask">
            <span className={`hero__digit${c === ':' ? ' hero__digit--colon' : ''}`}>{c}</span>
          </span>
        ))}
      </p>

      <div className="hero__who hero__reveal">
        {nearest ? (
          <>
            <p className="hero__doctor">
              {nearest.doctor}, {nearest.specialty}
            </p>
            <div className="hero__actions">
              <BookLink doctor={nearest.doctor} time={nearest.time}>
                Записаться на {nearest.time}
              </BookLink>
              <a href="#vremya" className="slot-btn slot-btn--line" data-cursor="Смотреть">
                Всё свободное время
              </a>
            </div>
          </>
        ) : (
          <div className="hero__actions">
            <BookLink>Записаться в Telegram</BookLink>
          </div>
        )}
      </div>

      <div className="hero__glass" id="glass-anchor" aria-hidden="true" />

      <div className="hero__bottom">
        <h1 className="hero__title">Врач принимает в назначенный час, без очереди в коридоре</h1>
        <p className="lead hero__reveal">
          Alexander Med — клиника в Юнусабаде. Шесть врачей, у каждого своё время приёма: свободные окна видно прямо
          здесь, запись в Telegram занимает минуту.
        </p>
      </div>
    </section>
  );
}
