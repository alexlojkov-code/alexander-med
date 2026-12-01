'use client';
// Liquid glass. Каждый элемент с data-liquid получает SVG-фильтр с картой смещения: у кромки стекло
// «втягивает» и изгибает фон, как толстая линза; в центре — почти без искажений. Работает через
// backdrop-filter: url(#…) — это умеют браузеры на Chromium. В Safari и Firefox остаётся матовое стекло
// с бликом и световой кромкой из CSS (.liquid).
// Здесь же — отслеживание курсора: блик на стекле и сферы WebGL-фона следуют за мышью.
import { useEffect } from 'react';
import { sceneState, isReducedMotion } from '@/lib/gsap';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Карта смещения для скруглённого прямоугольника: R — сдвиг по X, G — по Y, 128 — без сдвига. */
function displacementMap(w: number, h: number, radius: number, band: number) {
  const k = 0.5; // карта в половинном разрешении — фильтр растянет её сам
  const cw = Math.max(2, Math.ceil(w * k));
  const ch = Math.max(2, Math.ceil(h * k));
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(cw, ch);
  const r = Math.min(radius, w / 2, h / 2);
  const hx = w / 2 - r;
  const hy = h / 2 - r;
  for (let j = 0; j < ch; j++) {
    for (let i = 0; i < cw; i++) {
      const px = (i + 0.5) / k - w / 2;
      const py = (j + 0.5) / k - h / 2;
      const qx = Math.abs(px) - hx;
      const qy = Math.abs(py) - hy;
      // Расстояние до кромки (положительное внутри) и нормаль наружу.
      let dist: number;
      let nx = 0;
      let ny = 0;
      if (qx > 0 && qy > 0) {
        const len = Math.hypot(qx, qy) || 1;
        dist = r - len;
        nx = (qx / len) * Math.sign(px);
        ny = (qy / len) * Math.sign(py);
      } else if (qx > qy) {
        dist = r - qx;
        nx = Math.sign(px);
      } else {
        dist = r - qy;
        ny = Math.sign(py);
      }
      let dx = 0;
      let dy = 0;
      if (dist < band && dist > -1) {
        const t = 1 - Math.max(0, dist) / band;
        const s = t * t * (3 - 2 * t); // плавный рост к кромке
        dx = -nx * s;
        dy = -ny * s;
      }
      const o = (j * cw + i) * 4;
      img.data[o] = 128 + dx * 127;
      img.data[o + 1] = 128 + dy * 127;
      img.data[o + 2] = 128;
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL();
}

function isChromium() {
  const brands = (navigator as Navigator & { userAgentData?: { brands: { brand: string }[] } }).userAgentData?.brands;
  return Boolean(brands?.some((b) => /Chromium|Google Chrome|Microsoft Edge/.test(b.brand)));
}

export default function LiquidGlass() {
  useEffect(() => {
    const refract = isChromium();
    const reduced = isReducedMotion();
    let svg: SVGSVGElement | null = null;
    const filters = new Map<HTMLElement, { id: string; key: string }>();
    let counter = 0;

    if (refract) {
      svg = document.createElementNS(SVG_NS, 'svg');
      svg.setAttribute('aria-hidden', 'true');
      svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
      svg.appendChild(document.createElementNS(SVG_NS, 'defs'));
      document.body.appendChild(svg);
    }

    const build = (el: HTMLElement) => {
      if (!refract || !svg) return;
      const rect = el.getBoundingClientRect();
      const w = Math.round(el.offsetWidth || rect.width);
      const h = Math.round(el.offsetHeight || rect.height);
      if (w < 8 || h < 8) return;
      const radius = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
      const strength = Number(el.dataset.liquid || 1) || 1;
      const band = Math.min(Math.min(w, h) / 2, 22 + 10 * strength);
      const key = `${w}x${h}:${radius}:${strength}`;
      const prev = filters.get(el);
      if (prev?.key === key) return;
      const id = prev?.id ?? `lg-${++counter}`;
      svg.querySelector(`#${id}`)?.remove();
      const filter = document.createElementNS(SVG_NS, 'filter');
      filter.setAttribute('id', id);
      filter.setAttribute('x', '0');
      filter.setAttribute('y', '0');
      filter.setAttribute('width', String(w));
      filter.setAttribute('height', String(h));
      filter.setAttribute('filterUnits', 'userSpaceOnUse');
      filter.setAttribute('color-interpolation-filters', 'sRGB');
      const map = document.createElementNS(SVG_NS, 'feImage');
      map.setAttribute('href', displacementMap(w, h, radius, band));
      map.setAttribute('x', '0');
      map.setAttribute('y', '0');
      map.setAttribute('width', String(w));
      map.setAttribute('height', String(h));
      map.setAttribute('preserveAspectRatio', 'none');
      map.setAttribute('result', 'map');
      const disp = document.createElementNS(SVG_NS, 'feDisplacementMap');
      disp.setAttribute('in', 'SourceGraphic');
      disp.setAttribute('in2', 'map');
      disp.setAttribute('scale', String(Math.round(band * 1.1)));
      disp.setAttribute('xChannelSelector', 'R');
      disp.setAttribute('yChannelSelector', 'G');
      filter.append(map, disp);
      svg.firstChild!.appendChild(filter);
      filters.set(el, { id, key });
      const blur = el.dataset.liquidBlur ?? '3';
      el.style.setProperty('backdrop-filter', `url(#${id}) blur(${blur}px) saturate(1.8) brightness(1.04)`);
      el.style.setProperty('-webkit-backdrop-filter', `url(#${id}) blur(${blur}px) saturate(1.8) brightness(1.04)`);
      el.classList.add('is-refracting');
    };

    const ro = new ResizeObserver((entries) => entries.forEach((e) => build(e.target as HTMLElement)));
    const scan = () =>
      document.querySelectorAll<HTMLElement>('[data-liquid]').forEach((el) => {
        if (!filters.has(el)) {
          build(el);
          ro.observe(el);
        }
      });
    scan();
    const mo = new MutationObserver(scan);
    mo.observe(document.body, { childList: true, subtree: true });

    // Блик на стекле и сферы фона следуют за курсором (одно обновление за кадр).
    let raf = 0;
    let lastX = innerWidth * 0.3;
    let lastY = 0;
    const paint = () => {
      raf = 0;
      sceneState.pointerX = (lastX / innerWidth) * 2 - 1;
      sceneState.pointerY = -((lastY / innerHeight) * 2 - 1);
      document.querySelectorAll<HTMLElement>('.liquid').forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.bottom < 0 || r.top > innerHeight) return;
        el.style.setProperty('--lx', `${(((lastX - r.left) / r.width) * 100).toFixed(1)}%`);
        el.style.setProperty('--ly', `${(((lastY - r.top) / r.height) * 100).toFixed(1)}%`);
      });
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      lastX = e.clientX;
      lastY = e.clientY;
      if (!raf) raf = requestAnimationFrame(paint);
    };
    if (!reduced) addEventListener('pointermove', move, { passive: true });

    return () => {
      removeEventListener('pointermove', move);
      cancelAnimationFrame(raf);
      ro.disconnect();
      mo.disconnect();
      filters.forEach((_, el) => {
        el.style.removeProperty('backdrop-filter');
        el.style.removeProperty('-webkit-backdrop-filter');
        el.classList.remove('is-refracting');
      });
      svg?.remove();
    };
  }, []);
  return null;
}
