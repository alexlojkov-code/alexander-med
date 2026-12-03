'use client';
// Меню админки: подсвечивает текущий раздел.
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export type NavItem = { href: string; label: string };

export function Nav({ base, items }: { base: string; items: NavItem[] }) {
  const path = usePathname();
  return (
    <nav className="nav" aria-label="Разделы админки">
      {items.map((it) => {
        const href = `${base}${it.href === '/' ? '' : it.href}`;
        const active = it.href === '/' ? path === base : path.startsWith(href);
        return (
          <Link key={it.href} href={href} className={`nav__link${active ? ' is-active' : ''}`} aria-current={active ? 'page' : undefined}>
            {it.label}
          </Link>
        );
      })}
    </nav>
  );
}
