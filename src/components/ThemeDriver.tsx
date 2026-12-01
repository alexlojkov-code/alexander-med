'use client';
// «Утро → день → вечер»: цвет страницы меняется, когда секция с новой темой доходит до середины экрана.
import { useGSAP, gsap, ScrollTrigger, sceneState } from '@/lib/gsap';

const themes = {
  morning: { '--bg': '#e7e9e4', '--fg': '#1e2422', '--muted': 'rgba(30,36,34,0.64)', '--line': 'rgba(30,36,34,0.16)', day: 0 },
  day: { '--bg': '#0e5c4a', '--fg': '#eef2ee', '--muted': 'rgba(238,242,238,0.74)', '--line': 'rgba(238,242,238,0.22)', day: 0.5 },
  evening: { '--bg': '#1e2422', '--fg': '#e7e9e4', '--muted': 'rgba(231,233,228,0.66)', '--line': 'rgba(231,233,228,0.18)', day: 1 },
} as const;

type Theme = keyof typeof themes;

export default function ThemeDriver() {
  useGSAP(() => {
    const html = document.documentElement;
    const meta = document.querySelector('meta[name="theme-color"]');
    const apply = (name: Theme) => {
      const { day, ...vars } = themes[name];
      gsap.to(html, { ...vars, duration: 0.9, ease: 'power2.inOut', overwrite: 'auto' });
      gsap.to(sceneState, { day, duration: 1.6, ease: 'power2.inOut', overwrite: 'auto' });
      meta?.setAttribute('content', vars['--bg']);
    };
    const sections = gsap.utils.toArray<HTMLElement>('[data-theme]');
    sections.forEach((el, i) => {
      const name = el.dataset.theme as Theme;
      const prev = (sections[i - 1]?.dataset.theme as Theme) ?? 'morning';
      if (name === prev) return;
      ScrollTrigger.create({
        trigger: el,
        start: 'top 55%',
        refreshPriority: -1,
        onEnter: () => apply(name),
        onLeaveBack: () => apply(prev),
      });
    });
    // Закреплённые секции создаются позже (после данных) — пересчитываем всё в порядке страницы.
    const resync = () => {
      ScrollTrigger.sort();
      ScrollTrigger.refresh();
    };
    window.addEventListener('am:ready', resync);
    document.fonts?.ready.then(resync);
    return () => window.removeEventListener('am:ready', resync);
  });
  return null;
}
