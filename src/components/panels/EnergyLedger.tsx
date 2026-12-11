import type { EnergyCounters } from '@/sim/types';
import { SOURCE_COLORS } from '@/utils/colors';
import { fmt, money } from '@/utils/format';
import { Meter } from '@/components/ui/Controls';

export function EnergyLedger({ c }: { c: EnergyCounters }) {
  const rows = [
    { label: 'Solar PV', v: c.pv, color: SOURCE_COLORS.pv },
    { label: 'Wind', v: c.wind, color: SOURCE_COLORS.wind },
    { label: 'Battery discharged', v: c.batteryOut, color: SOURCE_COLORS.battery },
    { label: 'Grid import', v: c.gridImport, color: SOURCE_COLORS.grid },
    { label: 'Diesel', v: c.diesel, color: SOURCE_COLORS.diesel },
  ];
  const supply = rows.reduce((a, r) => a + r.v, 0) || 1;
  const renewable = c.pv + c.wind;
  const selfSuff = c.load > 0 ? Math.min(1, (renewable + c.batteryOut - c.batteryIn * 0) / Math.max(c.load, 1)) : 0;
  return (
    <div className="stack" style={{ gap: 14 }}>
      {rows.map((r) => (
        <div key={r.label} className="stack" style={{ gap: 5 }}>
          <div className="row between small">
            <span className="row">
              <span className="legend-swatch" style={{ background: r.color }} />
              {r.label}
            </span>
            <span className="num">
              {fmt(r.v)} <span className="muted">kWh · {fmt((r.v / supply) * 100)} %</span>
            </span>
          </div>
          <Meter value={r.v / supply} color={r.color} label={r.label} />
        </div>
      ))}
      <dl className="kv" style={{ marginTop: 6, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
        <dt>Load served</dt>
        <dd>{fmt(c.load)} kWh</dd>
        <dt>Exported · charged</dt>
        <dd>
          {fmt(c.gridExport)} · {fmt(c.batteryIn)} kWh
        </dd>
        <dt>Curtailed renewables</dt>
        <dd>{fmt(c.curtailed)} kWh</dd>
        <dt>Self-sufficiency</dt>
        <dd>{fmt(Math.min(100, selfSuff * 100))} %</dd>
        <dt>Net energy cost</dt>
        <dd>{money(c.cost)}</dd>
        <dt>CO₂ emitted</dt>
        <dd>{fmt(c.co2Kg)} kg</dd>
      </dl>
    </div>
  );
}
