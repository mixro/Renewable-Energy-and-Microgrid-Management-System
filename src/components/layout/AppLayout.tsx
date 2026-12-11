import { Menu } from 'lucide-react';
import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { ALL_NAV } from './nav';
import { Sidebar } from './Sidebar';
import { SimControls } from './SimControls';

export function AppLayout() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const current = ALL_NAV.find((n) => n.to === pathname) ?? ALL_NAV[0];
  return (
    <div className="app">
      <Sidebar open={open} onNavigate={() => setOpen(false)} />
      <div className="main" onClick={() => open && setOpen(false)}>
        <header className="topbar">
          <button className="btn icon ghost menu-btn" aria-label="Open navigation" onClick={(e) => (e.stopPropagation(), setOpen(true))}>
            <Menu size={18} />
          </button>
          <div className="title">
            <h1>{current.label}</h1>
            <span className="hide-sm">{current.description}</span>
          </div>
          <div className="spacer" />
          <SimControls />
        </header>
        <Outlet />
      </div>
    </div>
  );
}
