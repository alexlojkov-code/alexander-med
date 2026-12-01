'use client';
// Курсор-слот: над часами и врачами показывает подпись из data-cursor, над ссылками сжимается.
import { useEffect, useRef, useState } from 'react';
import { gsap, isFinePointer, isReducedMotion, sceneState } from '@/lib/gsap';

export default function Cursor() {
  const el = useRef<HTMLDivElement>(null);
  const [label, setLabel] = useState('');
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    if (!isFinePointer()) return;
    setEnabled(true);
    document.documentElement.classList.add('has-cursor');
    const node = el.current!;
    const reduced = isReducedMotion();
    const dur = reduced ? 0 : 0.35;
    const xTo = gsap.quickTo(node, 'x', { duration: dur, ease: 'power3.out' });
    const yTo = gsap.quickTo(node, 'y', { duration: dur, ease: 'power3.out' });

    const move = (e: PointerEvent) => {
      xTo(e.clientX);
      yTo(e.clientY);
      sceneState.pointerX = (e.clientX / innerWidth) * 2 - 1;
      sceneState.pointerY = -((e.clientY / innerHeight) * 2 - 1);
      node.classList.add('is-visible');
    };
    const over = (e: PointerEvent) => {
      const t = e.target as HTMLElement;
      const labelled = t.closest<HTMLElement>('[data-cursor]');
      const interactive = t.closest('a, button, [role="button"]');
      setLabel(labelled?.dataset.cursor ?? '');
      node.classList.toggle('is-label', Boolean(labelled));
      node.classList.toggle('is-link', !labelled && Boolean(interactive));
    };
    const leave = () => node.classList.remove('is-visible');

    addEventListener('pointermove', move, { passive: true });
    addEventListener('pointerover', over, { passive: true });
    document.addEventListener('pointerleave', leave);
    return () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerover', over);
      document.removeEventListener('pointerleave', leave);
      document.documentElement.classList.remove('has-cursor');
    };
  }, []);

  return (
    <div ref={el} className="cursor" aria-hidden="true" hidden={!enabled}>
      <span className="cursor__body">
        <span className="cursor__label">{label}</span>
      </span>
    </div>
  );
}
