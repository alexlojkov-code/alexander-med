'use client';
// Прелоадер-слот: ячейка расписания заполняется, а счётчик проходит день 08:00 → 20:00.
import { useRef } from 'react';
import { gsap, useGSAP, isReducedMotion, READY_EVENT } from '@/lib/gsap';

export default function Preloader() {
  const root = useRef<HTMLDivElement>(null);
  const clock = useRef<HTMLSpanElement>(null);

  useGSAP(
    () => {
      const done = () => {
        document.documentElement.classList.add('is-ready');
        window.dispatchEvent(new Event(READY_EVENT));
      };
      if (isReducedMotion()) {
        gsap.set(root.current, { autoAlpha: 0 });
        done();
        return;
      }
      const t = { m: 8 * 60 };
      const tl = gsap.timeline({ defaults: { ease: 'power2.inOut' } });
      tl.to('.preloader__fill', { scaleX: 1, duration: 1.5 }, 0)
        .to(
          t,
          {
            m: 20 * 60,
            duration: 1.5,
            onUpdate: () => {
              const m = Math.round(t.m / 30) * 30;
              if (clock.current)
                clock.current.textContent = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
            },
          },
          0,
        )
        .to('.preloader__inner', { autoAlpha: 0, y: -12, duration: 0.35, ease: 'power2.in' }, '+=0.15')
        .to(root.current, { clipPath: 'inset(0 0 100% 0)', duration: 0.8, ease: 'expo.inOut' }, '-=0.05')
        .add(done, '-=0.45')
        .set(root.current, { display: 'none' });
      // Страховка: во фоновой вкладке rAF замедлен — не держим посетителя на прелоадере дольше 4 секунд.
      const guard = window.setTimeout(() => tl.progress(1), 4000);
      return () => window.clearTimeout(guard);
    },
    { scope: root },
  );

  return (
    <div ref={root} className="preloader" aria-hidden="true">
      <div className="preloader__inner">
        <div className="preloader__slot">
          <span className="preloader__fill" />
        </div>
        <span ref={clock} className="preloader__clock num">
          08:00
        </span>
      </div>
    </div>
  );
}
