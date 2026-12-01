'use client';
// Кнопки записи. На этапе 4 они будут вести в Telegram-бота с параметром врача и времени
// (t.me/<бот>?start=d_<врач>_<время>); пока бот не подключён, показываем, куда приведёт кнопка.
import { useEffect, useRef, useState } from 'react';

type BookDetail = { doctor?: string; time?: string };

export function BookLink({
  doctor, time, className = 'slot-btn slot-btn--free', children, cursor = 'Записаться',
}: BookDetail & { className?: string; children: React.ReactNode; cursor?: string }) {
  return (
    <a
      href="#zapis"
      className={className}
      data-cursor={cursor}
      onClick={(e) => {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent<BookDetail>('am:book', { detail: { doctor, time } }));
      }}
    >
      {children}
    </a>
  );
}

export function BookToast() {
  const [msg, setMsg] = useState('');
  const timer = useRef<number>(0);
  useEffect(() => {
    const on = (e: Event) => {
      const { doctor, time } = (e as CustomEvent<BookDetail>).detail ?? {};
      const what = doctor ? `к врачу ${doctor}${time ? ` на ${time}` : ''}` : 'к любому врачу';
      setMsg(`Здесь откроется Telegram-бот с записью ${what}. Бота подключим на этапе 4 плана.`);
      clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setMsg(''), 5200);
    };
    window.addEventListener('am:book', on);
    return () => window.removeEventListener('am:book', on);
  }, []);
  return (
    <div className={`toast liquid liquid--dark${msg ? ' is-open' : ''}`} role="status" aria-live="polite">
      <span className="toast__slot" aria-hidden="true" />
      <p>{msg}</p>
    </div>
  );
}
