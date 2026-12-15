import { Menu, X } from 'lucide-react';
import { NavLink, useLocation } from 'react-router-dom';
import { ALL_NAV } from './nav';

/** Pages pinned to the phone tab bar, with short labels that fit one row. */
const TABS: { to: string; label: string }[] = [
  { to: '/', label: 'Control' },
  { to: '/site', label: 'Site' },
  { to: '/scenarios', label: 'Scenarios' },
  { to: '/forecast', label: 'Forecast' },
];

export function BottomNav({ menuOpen, onToggleMenu, onNavigate }: { menuOpen: boolean; onToggleMenu: () => void; onNavigate: () => void }) {
  const { pathname } = useLocation();
  const onOtherPage = !TABS.some((t) => t.to === pathname);
  return (
    <nav className="bottom-nav" aria-label="Quick navigation">
      {TABS.map((t) => {
        const item = ALL_NAV.find((n) => n.to === t.to)!;
        return (
          <NavLink key={t.to} to={t.to} end={t.to === '/'} className="bottom-tab" onClick={onNavigate} aria-label={item.label}>
            <item.icon size={20} />
            <span>{t.label}</span>
          </NavLink>
        );
      })}
      <button
        type="button"
        className={`bottom-tab more ${menuOpen || onOtherPage ? 'active' : ''}`}
        onClick={onToggleMenu}
        aria-label={menuOpen ? 'Close menu' : 'More pages'}
        aria-expanded={menuOpen}
      >
        {menuOpen ? <X size={20} /> : <Menu size={20} />}
        <span>{menuOpen ? 'Close' : 'More'}</span>
      </button>
    </nav>
  );
}
