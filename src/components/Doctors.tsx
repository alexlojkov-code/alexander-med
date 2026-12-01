'use client';
// Врачи: закреплённая горизонтальная лента (десктоп) и Flip-раскрытие карточки в профиль.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { gsap, Flip, useGSAP, isReducedMotion } from '@/lib/gsap';
import { doctors, formatPrice, nearestOpenDay, procedures, type Doctor } from '@/data/clinic';
import { toHHMM } from '@/core/slots';
import { BookLink } from './Book';

const initials = (name: string) =>
  name
    .split(' ')
    .map((p) => p[0])
    .join('');

type Free = Record<string, { label: string; times: string[] }>;

function Plate({ doctor, id }: { doctor: Doctor; id: string }) {
  return (
    <div className="plate" data-flip-id={id}>
      <span className="plate__initials" aria-hidden="true">
        {initials(doctor.name)}
      </span>
      <span className="plate__note">фото после съёмки</span>
    </div>
  );
}

export default function Doctors() {
  const root = useRef<HTMLElement>(null);
  const [free, setFree] = useState<Free>({});
  const [open, setOpen] = useState<Doctor | null>(null);
  const flipState = useRef<Flip.FlipState | null>(null);
  const lastTrigger = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const day = nearestOpenDay();
    const when = day.label.split(',')[0].toLowerCase();
    setFree(
      Object.fromEntries(
        day.byDoctor.map((d) => [d.doctor.slug, { label: when, times: d.free.map((s) => toHHMM(s.start)) }]),
      ),
    );
  }, []);

  useGSAP(
    () => {
      if (isReducedMotion()) return;
      const mm = gsap.matchMedia();
      mm.add('(min-width: 900px)', () => {
        const track = root.current!.querySelector<HTMLElement>('.doctors__track')!;
        const dist = () => Math.max(0, track.scrollWidth - innerWidth);
        gsap.to(track, {
          x: () => -dist(),
          ease: 'none',
          scrollTrigger: {
            trigger: '.doctors__pin',
            pin: true,
            start: 'top top',
            end: () => `+=${dist()}`,
            scrub: 0.8,
            invalidateOnRefresh: true,
            refreshPriority: 1,
          },
        });
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  const openProfile = useCallback((d: Doctor, btn: HTMLButtonElement) => {
    lastTrigger.current = btn;
    flipState.current = Flip.getState(`[data-flip-id="doc-${d.slug}"]`);
    window.__lenis?.stop();
    setOpen(d);
  }, []);

  const closing = useRef<{ state: Flip.FlipState; slug: string } | null>(null);

  const close = useCallback(() => {
    if (!open) return;
    if (!isReducedMotion()) {
      closing.current = { state: Flip.getState(`.profile [data-flip-id="doc-${open.slug}"]`), slug: open.slug };
    }
    setOpen(null);
    window.__lenis?.start();
    lastTrigger.current?.focus({ preventScroll: true });
  }, [open]);

  useLayoutEffect(() => {
    if (!open && closing.current) {
      // Плашка возвращается из профиля обратно в ленту.
      const { state, slug } = closing.current;
      closing.current = null;
      Flip.from(state, { targets: `.doctors [data-flip-id="doc-${slug}"]`, duration: 0.6, ease: 'expo.inOut' });
      return;
    }
    if (!open || !flipState.current) return;
    const dialog = document.querySelector<HTMLElement>('.profile');
    dialog?.querySelector<HTMLElement>('.profile__close')?.focus({ preventScroll: true });
    if (isReducedMotion()) return;
    Flip.from(flipState.current, {
      targets: `.profile [data-flip-id="doc-${open.slug}"]`,
      duration: 0.7,
      ease: 'expo.inOut',
      absolute: true,
    });
    gsap.from('.profile__body > *', { autoAlpha: 0, y: 24, duration: 0.6, stagger: 0.05, delay: 0.3, ease: 'power3.out' });
    gsap.from('.profile__backdrop', { autoAlpha: 0, duration: 0.4 });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [open, close]);

  return (
    <section ref={root} className="doctors" id="vrachi" data-theme="morning" aria-labelledby="doctors-title">
      <div className="doctors__pin">
        <div className="doctors__head">
          <h2 id="doctors-title" className="section-title">
            Шесть врачей, у каждого свой час
          </h2>
          <p className="lead">Откройте профиль, чтобы увидеть процедуры, цены и все свободные окна врача.</p>
        </div>
        <ul className="doctors__track">
          {doctors.map((d) => {
            const f = free[d.slug];
            return (
              <li key={d.slug} className="doc liquid liquid--solid">
                <button
                  type="button"
                  className="doc__open"
                  data-cursor="Профиль"
                  aria-haspopup="dialog"
                  onClick={(e) => openProfile(d, e.currentTarget)}
                >
                  {open?.slug === d.slug ? <div className="plate plate--ghost" /> : <Plate doctor={d} id={`doc-${d.slug}`} />}
                  <span className="doc__name">{d.name}</span>
                  <span className="doc__spec">
                    {d.specialty}, стаж {d.experience} лет, приём {d.sessionMinutes} минут
                  </span>
                </button>
                <p className="doc__next">
                  {f?.times.length ? (
                    <>
                      <span className="doc__dot" aria-hidden="true" />
                      Свободно {f.label} с <span className="num">{f.times[0]}</span>
                    </>
                  ) : (
                    'Ближайшие дни заняты'
                  )}
                </p>
              </li>
            );
          })}
        </ul>
      </div>

      {open && (
        <div className="profile" role="dialog" aria-modal="true" aria-labelledby="profile-name">
          <div className="profile__backdrop" onClick={close} />
          <div className="profile__sheet">
            <Plate doctor={open} id={`doc-${open.slug}`} />
            <div className="profile__body">
              <button type="button" className="profile__close slot-btn slot-btn--line" onClick={close}>
                Закрыть
              </button>
              <h3 id="profile-name" className="profile__name">
                {open.name}
              </h3>
              <p className="profile__spec">
                {open.specialty}, стаж {open.experience} лет. Приём длится {open.sessionMinutes} минут.
              </p>
              <p className="profile__bio">{open.bio}</p>
              <table className="profile__prices">
                <caption className="visually-hidden">Процедуры и цены</caption>
                <tbody>
                  {open.procedures.map((slug) => {
                    const p = procedures.find((x) => x.slug === slug)!;
                    return (
                      <tr key={slug}>
                        <th scope="row">{p.name}</th>
                        <td className="num">{formatPrice(p.price)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div className="profile__slots">
                <p className="profile__when">Свободно {free[open.slug]?.label}</p>
                <div className="profile__times">
                  {(free[open.slug]?.times ?? []).map((t) => (
                    <BookLink key={t} doctor={open.name} time={t} className="dial__slot dial__slot--free num" cursor={`На ${t}`}>
                      {t}
                    </BookLink>
                  ))}
                  {!free[open.slug]?.times.length && <span className="dial__note">Свободного времени пока нет</span>}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
