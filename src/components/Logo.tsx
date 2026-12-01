// Логотип «Время по кругу»: незамкнутое кольцо часов (300°), точка на «12 часах» и медицинский плюс.
// Кольцо — currentColor (тёмно-синий на светлом, светлый на тёмном), точка и плюс — кобальт.
export function LogoMark({ size = 32, className = 'logo-mark' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className={className}>
      <path
        className="logo-mark__ring"
        d="M24 5.5A18.5 18.5 0 1 1 7.98 14.75"
        fill="none"
        stroke="currentColor"
        strokeWidth="3.6"
        strokeLinecap="round"
        pathLength={1}
      />
      <circle className="logo-mark__dot" cx="24" cy="5.5" r="3.7" fill="var(--logo-accent, #2d5bd7)" />
      <path
        className="logo-mark__plus"
        d="M24 16.5v15M16.5 24h15"
        fill="none"
        stroke="var(--logo-accent, #2d5bd7)"
        strokeWidth="4.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Logo({ size = 32 }: { size?: number }) {
  return (
    <span className="logo">
      <LogoMark size={size} />
      <span className="logo__word">Alexander Med</span>
    </span>
  );
}
