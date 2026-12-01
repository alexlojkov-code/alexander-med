import type { Metadata, Viewport } from 'next';
import { Geologica } from 'next/font/google';
import './globals.css';

const display = Geologica({
  subsets: ['latin', 'cyrillic'],
  variable: '--font-display',
  display: 'swap',
  axes: ['CRSV', 'SHRP', 'slnt'],
});

export const metadata: Metadata = {
  title: 'Alexander Med — клиника в Юнусабаде, запись к врачу на точное время',
  description:
    'Шесть врачей: кардиолог, ЛОР, гинеколог, невролог, дерматолог, реабилитолог. Свободное время видно на сайте, запись в Telegram за минуту.',
};

export const viewport: Viewport = {
  themeColor: '#DDE3F3',
  width: 'device-width',
  initialScale: 1,
};

// Класс js включает прелоадер и анимации; без JS страница показывается сразу целиком.
const boot = `document.documentElement.classList.add('js');`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" className={display.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: boot }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
