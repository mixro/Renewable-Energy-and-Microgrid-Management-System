import { Zap } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { SITE } from '@/sim/config';
import { useSim } from '@/state/SimulationContext';
import { NAV } from './nav';

export function Sidebar({ open, onNavigate }: { open: boolean; onNavigate: () => void }) {
  const { state } = useSim();
  const alarmDot = (to: string): string | undefined => {
    if (to === '/grid' && !state.grid.available) return 'var(--st-crit)';
    if (to === '/diesel' && state.diesels.some((d) => d.state === 'running' || d.state === 'starting')) return 'var(--c-diesel)';
    if (to === '/storage' && state.batteries[0].soc < state.controls.reserveSoc) return 'var(--st-warn)';
    if (to === '/loads' && state.feeders.some((f) => f.shed)) return 'var(--st-warn)';
    if (to === '/wind' && state.turbines.some((t) => t.status === 'stopped')) return 'var(--st-warn)';
    if (to === '/scenarios' && state.scenario) return 'var(--accent)';
    return undefined;
  };
  return (
    <aside className={`sidebar ${open ? 'open' : ''}`} aria-label="Main navigation">
      <div className="brand">
        <div className="brand-mark">
          <Zap size={20} strokeWidth={2.5} />
        </div>
        <div>
          <div className="brand-name">GridTwin</div>
          <div className="brand-sub">Microgrid digital twin</div>
        </div>
      </div>
      {NAV.map((sec) => (
        <nav className="nav-section" key={sec.section}>
          <div className="nav-label">{sec.section}</div>
          {sec.items.map((it) => {
            const dot = alarmDot(it.to);
            return (
              <NavLink key={it.to} to={it.to} end={it.to === '/'} className="nav-link" onClick={onNavigate}>
                <it.icon size={17} />
                {it.label}
                {dot && <span className="dot" style={{ background: dot }} aria-label="attention" />}
              </NavLink>
            );
          })}
        </nav>
      ))}
      <div className="sidebar-foot">
        <div style={{ color: 'var(--text-secondary)', fontWeight: 600, marginBottom: 4 }}>{SITE.name}</div>
        <div>
          {Math.abs(SITE.latitude).toFixed(1)}° {SITE.latitude < 0 ? 'S' : 'N'} · {SITE.longitude.toFixed(1)}° E
        </div>
        <div>900 kWp PV · 300 kW wind · 1.2 MWh BESS · 600 kW diesel</div>
      </div>
    </aside>
  );
}
