'use client';
// Lenis — только на десктопе с мышью; на тач-устройствах и при reduced motion — родной скролл.
import { useEffect } from 'react';
import Lenis from 'lenis';
import { gsap, ScrollTrigger, isFinePointer, isReducedMotion } from '@/lib/gsap';

declare global {
  interface Window { __lenis?: Lenis }
}

export default function SmoothScroll() {
  useEffect(() => {
    if (!isFinePointer() || isReducedMotion()) return;
    const lenis = new Lenis({ lerp: 0.1, anchors: { offset: -72 } });
    window.__lenis = lenis;
    lenis.on('scroll', ScrollTrigger.update);
    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    // До окончания прелоадера страница не скроллится.
    if (!document.documentElement.classList.contains('is-ready')) {
      lenis.stop();
      const start = () => lenis.start();
      window.addEventListener('am:ready', start, { once: true });
    }
    return () => {
      gsap.ticker.remove(tick);
      lenis.destroy();
      delete window.__lenis;
    };
  }, []);
  return null;
}
