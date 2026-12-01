'use client';
// Появление логотипа при загрузке:
// знак проявляется из размытия → вспыхивает точка «12 часов» → кольцо прорисовывается по кругу,
// счётчик идёт 08:00 → 20:00 → появляется плюс и надпись по буквам → знак плавно перелетает
// на своё место в шапке, фон растворяется, шапка проявляется.
import { useRef } from 'react';
import { gsap, SplitText, useGSAP, isReducedMotion, READY_EVENT } from '@/lib/gsap';
import { LogoMark } from './Logo';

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
        gsap.set(root.current, { autoAlpha: 0, display: 'none' });
        done();
        return;
      }

      const mark = root.current!.querySelector<SVGSVGElement>('.preloader__mark')!;
      const headerMark = document.querySelector<SVGSVGElement>('.header__logo .logo-mark');
      const headerWord = document.querySelector<HTMLElement>('.header__logo .logo__word');
      // Капсулу с логотипом не сдвигаем: знак прилетает точно в её текущее место.
      const headerRest = gsap.utils.toArray<HTMLElement>('.header__nav, .header__cta');
      const word = SplitText.create('.preloader__word', { type: 'chars', mask: 'chars' });

      gsap.set(mark, { autoAlpha: 0, scale: 0.86, filter: 'blur(10px)', transformOrigin: '50% 50%' });
      gsap.set('.preloader__mark .logo-mark__dot', { scale: 0, transformOrigin: '50% 50%' });
      gsap.set('.preloader__mark .logo-mark__ring', { strokeDasharray: 1, strokeDashoffset: 1 });
      gsap.set('.preloader__mark .logo-mark__plus', { scale: 0, transformOrigin: '50% 50%' });
      gsap.set(word.chars, { yPercent: 110 });
      gsap.set('.preloader__clock', { autoAlpha: 0 });
      if (headerMark) gsap.set(headerMark, { autoAlpha: 0 });
      if (headerWord) gsap.set(headerWord, { autoAlpha: 0, x: -10 });
      gsap.set(headerRest, { y: -14 });
      gsap.set('.header__nav, .header__cta', { autoAlpha: 0 });

      const t = { m: 8 * 60 };
      const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
      tl.to(mark, { autoAlpha: 1, scale: 1, filter: 'blur(0px)', duration: 1 }, 0)
        .to('.preloader__mark .logo-mark__dot', { scale: 1, duration: 0.6, ease: 'back.out(2.4)' }, 0.25)
        .to('.preloader__mark .logo-mark__ring', { strokeDashoffset: 0, duration: 1.4, ease: 'power2.inOut' }, 0.4)
        .to('.preloader__clock', { autoAlpha: 1, duration: 0.4 }, 0.4)
        .to(
          t,
          {
            m: 20 * 60,
            duration: 1.4,
            ease: 'power2.inOut',
            onUpdate: () => {
              const m = Math.round(t.m / 30) * 30;
              if (clock.current)
                clock.current.textContent = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
            },
          },
          0.4,
        )
        .to('.preloader__mark .logo-mark__plus', { scale: 1, duration: 0.7, ease: 'back.out(1.8)' }, 1.5)
        .to(word.chars, { yPercent: 0, duration: 0.8, stagger: 0.03, ease: 'expo.out' }, 1.3)
        .addLabel('fly', '+=0.25')
        .to(['.preloader__word', '.preloader__clock'], { autoAlpha: 0, y: -8, duration: 0.35, ease: 'power2.in' }, 'fly')
        .to(root.current, { backgroundColor: 'rgba(221,227,243,0)', duration: 0.9, ease: 'power2.inOut' }, 'fly+=0.15')
        .add(done, 'fly+=0.35');

      // Перелёт знака в шапку: считаем разницу положений и масштаб в момент старта.
      if (headerMark) {
        tl.to(
          mark,
          {
            duration: 1,
            ease: 'expo.inOut',
            x: () => {
              const a = mark.getBoundingClientRect();
              const b = headerMark.getBoundingClientRect();
              return b.left + b.width / 2 - (a.left + a.width / 2) + (gsap.getProperty(mark, 'x') as number);
            },
            y: () => {
              const a = mark.getBoundingClientRect();
              const b = headerMark.getBoundingClientRect();
              return b.top + b.height / 2 - (a.top + a.height / 2) + (gsap.getProperty(mark, 'y') as number);
            },
            scale: () => headerMark.getBoundingClientRect().width / (mark.getBoundingClientRect().width / (gsap.getProperty(mark, 'scale') as number)),
          },
          'fly',
        )
          .set(headerMark, { autoAlpha: 1 })
          .set(root.current, { display: 'none' });
      } else {
        tl.to(mark, { autoAlpha: 0, duration: 0.4 }, 'fly').set(root.current, { display: 'none' });
      }
      if (headerWord) tl.to(headerWord, { autoAlpha: 1, x: 0, duration: 0.6 }, '>-0.05');
      tl.to(headerRest, { y: 0, autoAlpha: 1, duration: 0.7, stagger: 0.06 }, '<');

      // Страховка: в фоновой вкладке rAF замедлен — не держим посетителя на прелоадере дольше 5 секунд.
      const guard = window.setTimeout(() => tl.progress(1), 5000);
      return () => window.clearTimeout(guard);
    },
    { scope: root },
  );

  return (
    <div ref={root} className="preloader" aria-hidden="true">
      <div className="preloader__inner">
        <LogoMark size={104} className="logo-mark preloader__mark" />
        <span className="preloader__word">Alexander Med</span>
        <span ref={clock} className="preloader__clock num">
          08:00
        </span>
      </div>
    </div>
  );
}
