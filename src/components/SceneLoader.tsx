'use client';
// Ленивая загрузка WebGL: после прелоадера и только если браузер умеет WebGL.
import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { isFinePointer, isReducedMotion, sceneState, READY_EVENT } from '@/lib/gsap';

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
  const [mode, setMode] = useState<null | { glass: boolean }>(null);
  useEffect(() => {
    if (!hasWebGL()) return;
    sceneState.reduced = isReducedMotion();
    const glass = isFinePointer() && innerWidth >= 900;
    const start = () => {
      const idle = window.requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 200));
      idle(() => setMode({ glass }));
    };
    if (document.documentElement.classList.contains('is-ready')) start();
    else window.addEventListener(READY_EVENT, start, { once: true });
  }, []);
  return mode ? <Scene glass={mode.glass} /> : null;
}
