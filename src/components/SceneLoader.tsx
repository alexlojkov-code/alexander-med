'use client';
// Ленивая загрузка WebGL: после прелоадера и только если браузер умеет WebGL.
import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { isReducedMotion, sceneState, READY_EVENT } from '@/lib/gsap';

const Scene = dynamic(() => import('./Scene'), { ssr: false });

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

export default function SceneLoader() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!hasWebGL()) return;
    sceneState.reduced = isReducedMotion();
    const start = () => {
      const idle = window.requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 200));
      idle(() => setOn(true));
    };
    if (document.documentElement.classList.contains('is-ready')) start();
    else window.addEventListener(READY_EVENT, start, { once: true });
  }, []);
  return on ? <Scene /> : null;
}
