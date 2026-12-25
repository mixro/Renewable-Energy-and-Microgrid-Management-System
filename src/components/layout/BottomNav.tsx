import { Menu, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { ALL_NAV } from './nav';

/** Short labels so every tab fits under its icon. */
const SHORT: Record<string, string> = {
  '/': 'Control',
  '/network': 'Network',
  '/learn': 'Learn',
  '/site': 'Site',
  '/scenarios': 'Scenarios',
  '/forecast': 'Forecast',
  '/analytics': 'Analytics',
  '/events': 'Events',
  '/solar': 'Solar',
  '/wind': 'Wind',
  '/storage': 'Battery',
  '/diesel': 'Diesel',
  '/grid': 'Grid',
  '/loads': 'Loads',
  '/config': 'Design',
};

export function BottomNav({ menuOpen, onToggleMenu, onNavigate }: { menuOpen: boolean; onToggleMenu: () => void; onNavigate: () => void }) {
  const { pathname } = useLocation();
  const stripRef = useRef<HTMLDivElement>(null);

  // keep the current page's tab in view when the route changes
  useEffect(() => {
    const strip = stripRef.current;
    const tab = strip?.querySelector<HTMLElement>('.bottom-tab.active');
    if (!strip || !tab) return;
    const left = tab.offsetLeft - (strip.clientWidth - tab.offsetWidth) / 2;
    strip.scrollTo({ left: Math.max(0, left), behavior: 'smooth' });
  }, [pathname]);

  return (
    <nav className="bottom-nav" aria-label="Quick navigation">
      <div className="bottom-strip" ref={stripRef}>
        {ALL_NAV.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.to === '/'} className="bottom-tab" onClick={onNavigate} aria-label={item.label}>
            <item.icon size={20} />
            <span>{SHORT[item.to] ?? item.label}</span>
          </NavLink>
        ))}
      </div>
      <button
        type="button"
        className={`bottom-tab more ${menuOpen ? 'active' : ''}`}
        onClick={onToggleMenu}
        aria-label={menuOpen ? 'Close menu' : 'Open menu'}
        aria-expanded={menuOpen}
      >
        {menuOpen ? <X size={20} /> : <Menu size={20} />}
        <span>{menuOpen ? 'Close' : 'More'}</span>
      </button>
    </nav>
  );
}
