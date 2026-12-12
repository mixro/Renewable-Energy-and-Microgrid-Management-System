import { renewableShare } from '@/sim/engine';
import { useSim } from '@/state/SimulationContext';
import { SOURCE_COLORS } from '@/utils/colors';
import { Meter } from '@/components/ui/Controls';
import { SITE } from '@/sim/config';

/** Compact always-visible health summary in the sidebar footer. */
export function SystemHealth() {
  const { state: s } = useSim();
  const b = s.batteries[0];
  const share = renewableShare(s.flows);
  const supply = s.flows.load > 0 ? s.flows.load / Math.max(1, s.flows.demand) : 0;
  const mode = s.bus.mode;
  return (
    <div className="sys-health">
      <div className="row between">
        <span className="sys-title">{SITE.name}</span>
        <span className={`sys-dot ${mode}`} title={mode} />
      </div>
      <div className="xs muted" style={{ marginBottom: 10 }}>
        {mode === 'grid-connected' ? 'Grid-connected' : mode === 'islanded' ? `Islanded · ${s.bus.formingSource} forming` : 'Blackout'} ·{' '}
        {s.bus.mode === 'blackout' ? '0.00' : s.bus.frequency.toFixed(2)} Hz
      </div>
      {[
        { l: 'Battery', v: b.soc, c: SOURCE_COLORS.battery, t: `${(b.soc * 100).toFixed(0)} %` },
        { l: 'Renewable', v: share, c: SOURCE_COLORS.wind, t: `${(share * 100).toFixed(0)} %` },
        { l: 'Load served', v: supply, c: supply < 0.99 ? 'var(--st-warn)' : 'var(--st-good)', t: `${(supply * 100).toFixed(0)} %` },
      ].map((r) => (
        <div key={r.l} className="sys-row">
          <div className="row between xs">
            <span className="secondary">{r.l}</span>
            <span className="mono">{r.t}</span>
          </div>
          <Meter value={r.v} color={r.c} label={r.l} />
        </div>
      ))}
    </div>
  );
}
