'use client';
// Единая регистрация GSAP и плагинов (все плагины GSAP бесплатны с 2025 года).
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { Flip } from 'gsap/Flip';
import { useGSAP } from '@gsap/react';

if (typeof window !== 'undefined') {
  gsap.registerPlugin(useGSAP, ScrollTrigger, SplitText, Flip);
}

export { gsap, ScrollTrigger, SplitText, Flip, useGSAP };

/** Общее состояние для WebGL-сцены: пишется из DOM-анимаций, читается в useFrame. */
export const sceneState = {
  day: 0, // 0 — утро, 0.5 — день, 1 — вечер
  pointerX: 0, // -1…1
  pointerY: 0,
  reduced: false,
};

export const isReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const isFinePointer = () =>
  typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches;

/** Событие «прелоадер закончился, можно открывать первый экран». */
export const READY_EVENT = 'am:ready';
