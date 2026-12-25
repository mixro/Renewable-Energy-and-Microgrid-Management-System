import { ChevronRight, Menu } from 'lucide-react';
import { ThemeToggle } from './ThemeToggle';
import { Suspense, useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { SITE } from '@/sim/config';
import { GuidedBar } from '@/components/simulation/GuidedBar';
import { ExerciseBar } from '@/learn/ExerciseBar';
import { LessonBar } from '@/learn/LessonBar';
import { ALL_NAV, NAV } from './nav';
import { Sidebar } from './Sidebar';
import { SimControls } from './SimControls';
import { AlarmCenter } from './AlarmCenter';
import { BottomNav } from './BottomNav';

export function AppLayout() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const current = ALL_NAV.find((n) => n.to === pathname) ?? ALL_NAV[0];
  const section = NAV.find((s) => s.items.includes(current))?.section;

  useEffect(() => {
    document.title = `${current.label} · GridTwin`;
    window.scrollTo({ top: 0 });
  }, [current]);

  return (
    <div className="app">
      <Sidebar open={open} onNavigate={() => setOpen(false)} />
      <div className="main" onClick={() => open && setOpen(false)}>
        <header className="topbar">
          <button className="btn icon ghost menu-btn" aria-label="Open navigation" onClick={(e) => (e.stopPropagation(), setOpen(true))}>
            <Menu size={18} />
          </button>
          <nav className="crumbs" aria-label="Breadcrumb">
            <span className="hide-sm">{SITE.name}</span>
            <ChevronRight size={14} className="hide-sm" />
            <span className="hide-sm">{section}</span>
            <ChevronRight size={14} className="hide-sm" />
            <strong>{current.label}</strong>
          </nav>
          <div className="spacer" />
          <SimControls />
          <ThemeToggle />
          <AlarmCenter />
        </header>
        <LessonBar />
        <ExerciseBar />
        <GuidedBar />
        <Suspense
          fallback={
            <main className="page">
              <div className="skeleton" />
              <div className="skeleton" style={{ height: 320 }} />
            </main>
          }
        >
          <Outlet />
        </Suspense>
        <footer className="app-footer">
          <span>GridTwin · microgrid digital twin</span>
          <span>Simulated data · physics-based models · not connected to live SCADA</span>
        </footer>
      </div>
      <BottomNav menuOpen={open} onToggleMenu={() => setOpen((o) => !o)} onNavigate={() => setOpen(false)} />
    </div>
  );
}
