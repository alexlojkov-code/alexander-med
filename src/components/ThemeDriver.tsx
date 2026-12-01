'use client';
// Смена тона при скролле: светлая дымка → чуть глубже голубой → тёмно-синий подвал.
import { useGSAP, gsap, ScrollTrigger, sceneState } from '@/lib/gsap';

const themes = {
  morning: { '--bg': '#dde3f3', '--fg': '#141a33', '--muted': 'rgba(20,26,51,0.62)', '--line': 'rgba(20,26,51,0.1)', day: 0 },
  day: { '--bg': '#d3daf0', '--fg': '#141a33', '--muted': 'rgba(20,26,51,0.64)', '--line': 'rgba(20,26,51,0.12)', day: 0.25 },
  evening: { '--bg': '#141a33', '--fg': '#eef1fb', '--muted': 'rgba(238,241,251,0.66)', '--line': 'rgba(238,241,251,0.14)', day: 1 },
} as const;

type Theme = keyof typeof themes;

export default function ThemeDriver() {
  useGSAP(() => {
    const html = document.documentElement;
    const meta = document.querySelector('meta[name="theme-color"]');
    const apply = (name: Theme) => {
      const { day, ...vars } = themes[name];
      gsap.to(html, { ...vars, duration: 0.9, ease: 'power2.inOut', overwrite: 'auto' });
      gsap.to(sceneState, { day, duration: 1.4, ease: 'power2.inOut', overwrite: 'auto' });
      meta?.setAttribute('content', vars['--bg']);
    };
    const sections = gsap.utils.toArray<HTMLElement>('[data-theme]');
    sections.forEach((el, i) => {
      const name = el.dataset.theme as Theme;
      const prev = (sections[i - 1]?.dataset.theme as Theme) ?? 'morning';
      if (name === prev) return;
      ScrollTrigger.create({
        trigger: el,
        start: 'top 60%',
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
