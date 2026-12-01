import type { Metadata, Viewport } from 'next';
import { Geologica, Literata } from 'next/font/google';
import './globals.css';

const display = Geologica({
  subsets: ['latin', 'cyrillic'],
  variable: '--font-display',
  display: 'swap',
  axes: ['CRSV', 'SHRP', 'slnt'],
});

const text = Literata({
  subsets: ['latin', 'cyrillic'],
  variable: '--font-text',
  display: 'swap',
  axes: ['opsz'],
  style: ['normal', 'italic'],
});

export const metadata: Metadata = {
  title: 'Alexander Med — клиника в Юнусабаде, запись к врачу на точное время',
  description:
    'Шесть врачей: кардиолог, ЛОР, гинеколог, невролог, дерматолог, реабилитолог. Свободное время видно на сайте, запись в Telegram за минуту.',
};

export const viewport: Viewport = {
  themeColor: '#E7E9E4',
  width: 'device-width',
  initialScale: 1,
};

// Класс js включает прелоадер и анимации; без JS страница показывается сразу целиком.
const boot = `document.documentElement.classList.add('js');`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" className={`${display.variable} ${text.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: boot }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
