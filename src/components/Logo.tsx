// Знак клиники — слот: ячейка расписания 1 : 3 с заполненным временем.
export function SlotMark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size / 3} viewBox="0 0 60 20" aria-hidden="true" className="slot-mark">
      <rect x="1" y="1" width="58" height="18" rx="9" fill="none" stroke="currentColor" strokeWidth="2" />
      <rect x="5" y="5" width="30" height="10" rx="5" fill="var(--amber)" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="logo">
      <SlotMark />
      <span className="logo__word">Alexander Med</span>
    </span>
  );
}
