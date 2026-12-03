import { adminBase, requireAdmin } from '@/server/auth';
import { logoutAction } from '@/server/actions';
import { Nav, type NavItem } from '@/admin/Nav';
import { ROLE_LABEL } from '@/admin/labels';
import { LogoMark } from '@/components/Logo';

const common: NavItem[] = [
  { href: '/', label: 'День' },
  { href: '/zapis/new', label: 'Новая запись' },
  { href: '/patients', label: 'Пациенты' },
  { href: '/kassa', label: 'Касса' },
];
const ownerOnly: NavItem[] = [
  { href: '/doctors', label: 'Врачи и график' },
  { href: '/procedures', label: 'Процедуры и цены' },
  { href: '/reports', label: 'Отчёты' },
  { href: '/staff', label: 'Сотрудники' },
  { href: '/log', label: 'Журнал действий' },
  { href: '/settings', label: 'Настройки записи' },
];

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  const items = admin.role === 'owner' ? [...common, ...ownerOnly] : common;
  return (
    <div className="panel">
      <aside className="side">
        <div className="side__brand">
          <LogoMark size={28} />
          <span>Alexander Med</span>
        </div>
        <Nav base={adminBase()} items={items} />
        <div className="side__me">
          <p className="side__name">{admin.full_name}</p>
          <p className="side__role">{ROLE_LABEL[admin.role]}</p>
          <form action={logoutAction}>
            <button className="btn btn--ghost btn--sm">Выйти</button>
          </form>
        </div>
      </aside>
      <main className="main">{children}</main>
    </div>
  );
}
