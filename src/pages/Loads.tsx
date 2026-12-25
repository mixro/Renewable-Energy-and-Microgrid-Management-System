import { Activity, AlertTriangle, HeartPulse, Layers, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { useMemo } from 'react';
import { BalanceHow } from '@/components/how/HowItWorks';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/layout/PageHeader';
import { Stat } from '@/components/ui/Stat';
import { Badge, type Tone } from '@/components/ui/Badge';
import { Meter, Slider, Switch, ToggleRow } from '@/components/ui/Controls';
import { Legend, TimeChart } from '@/components/charts/TimeChart';
import { profileAt } from '@/sim/models/load';
import { lineCurrent } from '@/sim/models/reactive';
import type { LoadClass } from '@/sim/types';
import { setControl, setFeederBreaker, setOverride } from '@/state/actions';
import { useSim } from '@/state/SimulationContext';
import { SOURCE_COLORS } from '@/utils/colors';
import { fmt } from '@/utils/format';

const CLASS_TONE: Record<LoadClass, Tone> = { critical: 'crit', essential: 'info', deferrable: 'idle' };
const CLASS_COLOR: Record<LoadClass, string> = { critical: 'var(--c-grid)', essential: 'var(--c-wind)', deferrable: 'var(--c-pv)' };

export default function Loads() {
  const { state: s, history, update } = useSim();
  const byClass = (c: LoadClass) => s.feeders.filter((f) => f.loadClass === c);
  const sum = (c: LoadClass, k: 'demandKW' | 'servedKW') => byClass(c).reduce((a, f) => a + f[k], 0);
  const shed = s.feeders.filter((f) => f.shed);
  const critServed = sum('critical', 'servedKW') / Math.max(1, sum('critical', 'demandKW'));

  // Typical 24-h demand by class (feeder profiles × base load × multiplier)
  const profile = useMemo(
    () =>
      Array.from({ length: 97 }, (_, k) => {
        const h = k / 4;
        const row: Record<string, number> = { t: h * 3600 };
        (['critical', 'essential', 'deferrable'] as LoadClass[]).forEach((c) => {
          row[c] = s.feeders.filter((f) => f.loadClass === c).reduce((a, f) => a + f.baseKW * profileAt(f.profile, h % 24), 0) * s.overrides.loadMultiplier;
        });
        return row as { t: number };
      }),
    [s.feeders, s.overrides.loadMultiplier],
  );

  return (
    <main className="page">
      <PageHeader />
      <div className="grid cols-5">
        <Stat label="Total demand" icon={<Activity size={14} />} color={SOURCE_COLORS.load} value={fmt(s.flows.demand)} unit="kW" foot={`Load factor ×${s.overrides.loadMultiplier.toFixed(2)}`} />
        <Stat label="Served" icon={<ShieldCheck size={14} />} color="var(--st-good)" value={fmt(s.flows.load)} unit="kW" foot={`${fmt((s.flows.load / Math.max(1, s.flows.demand)) * 100)} % of demand`} />
        <Stat label="Critical supply" icon={<HeartPulse size={14} />} color="var(--c-grid)" value={fmt(critServed * 100)} unit="%" foot="Hospital and water pumping" />
        <Stat label="Feeders shed" icon={<AlertTriangle size={14} />} color={shed.length ? 'var(--st-warn)' : 'var(--st-good)'} value={shed.length} foot={shed.length ? shed.map((f) => f.name.split(' ')[0]).join(', ') : 'None'} />
        <Stat label="Unserved today" icon={<Layers size={14} />} color="var(--st-crit)" value={fmt(s.today.unserved)} unit="kWh" foot="Energy not supplied (ENS)" />
      </div>

      <Card title="Feeders" icon={<Layers size={16} />} subtitle="Load shedding sheds deferrable feeders first, then essential ones. Critical feeders are never shed." flush>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Feeder</th>
                <th>Priority</th>
                <th>Profile</th>
                <th className="num">Demand</th>
                <th className="num">Served</th>
                <th className="num">Power factor</th>
                <th className="num">Current</th>
                <th style={{ width: 130 }}>Share of demand</th>
                <th>Supply</th>
                <th>Breaker</th>
              </tr>
            </thead>
            <tbody>
              {s.feeders.map((f) => (
                <tr key={f.id}>
                  <td>{f.name}</td>
                  <td>
                    <Badge tone={CLASS_TONE[f.loadClass]}>{f.loadClass}</Badge>
                  </td>
                  <td className="secondary">{f.profile}</td>
                  <td className="num mono">{fmt(f.demandKW, 1)} kW</td>
                  <td className="num mono">{fmt(f.servedKW, 1)} kW</td>
                  <td className="num mono">{f.powerFactor.toFixed(2)}</td>
                  <td className="num mono">{fmt(lineCurrent(f.servedKW, f.kvar, 0.415 * s.bus.voltagePu))} A</td>
                  <td>
                    <Meter value={f.demandKW / Math.max(1, s.flows.demand)} color={CLASS_COLOR[f.loadClass]} label="share" />
                  </td>
                  <td>
                    {s.bus.mode === 'blackout' ? (
                      <Badge tone="crit">De-energised</Badge>
                    ) : f.breaker === 'tripped' ? (
                      <Badge tone="crit">Tripped</Badge>
                    ) : f.breaker === 'open' ? (
                      <Badge tone="idle">Isolated</Badge>
                    ) : f.shed ? (
                      <Badge tone="warn">Shed</Badge>
                    ) : f.servedKW < f.demandKW - 0.5 ? (
                      <Badge tone="warn">Brown-out</Badge>
                    ) : (
                      <Badge tone="good">Supplied</Badge>
                    )}
                  </td>
                  <td>
                    <Switch on={f.breaker === 'closed'} label={`${f.name} breaker closed`} onChange={(v) => update(setFeederBreaker(f.id, v ? 'closed' : 'open'))} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <BalanceHow />

      <div className="grid cols-3">
        <Card className="span-2" title="Demand vs served" icon={<Activity size={16} />} subtitle="The gap between the lines is load shed or unserved">
          <div className="stack">
            <Legend
              items={[
                { label: 'Demand', color: 'var(--st-idle)', line: true, dashed: true },
                { label: 'Served', color: SOURCE_COLORS.load },
              ]}
            />
            <TimeChart
              data={history}
              unit="kW"
              height={240}
              series={[
                { key: 'load', label: 'Served', color: SOURCE_COLORS.load, type: 'area', fillOpacity: 0.12 },
                { key: 'demand', label: 'Demand', color: 'var(--st-idle)', dashed: true, width: 1.5 },
              ]}
            />
          </div>
        </Card>
        <Card title="Demand-side controls" icon={<SlidersHorizontal size={16} />}>
          <div className="stack">
            <Slider
              label="Load multiplier"
              value={s.overrides.loadMultiplier}
              min={0.5}
              max={1.6}
              step={0.05}
              display={`×${s.overrides.loadMultiplier.toFixed(2)}`}
              onChange={(v) => update(setOverride('loadMultiplier', v))}
            />
            <ToggleRow
              label="Automatic load shedding"
              hint="Off: deficits become a proportional brown-out of every feeder"
              on={s.controls.loadShedding}
              onChange={(v) => update(setControl('loadShedding', v))}
            />
            <div className="stack" style={{ gap: 8, marginTop: 4 }}>
              {(['critical', 'essential', 'deferrable'] as LoadClass[]).map((c) => (
                <div key={c} className="row between small">
                  <span className="row">
                    <span className="legend-swatch" style={{ background: CLASS_COLOR[c] }} />
                    {c}
                  </span>
                  <span className="mono">
                    {fmt(sum(c, 'servedKW'))} / {fmt(sum(c, 'demandKW'))} kW
                  </span>
                </div>
              ))}
            </div>
          </div>
        </Card>
      </div>

      <Card title="Typical daily profile by priority class" icon={<Layers size={16} />} subtitle="Stacked 24-hour demand shape used by the load model">
        <div className="stack">
          <Legend items={(['critical', 'essential', 'deferrable'] as LoadClass[]).map((c) => ({ label: c, color: CLASS_COLOR[c] }))} />
          <TimeChart
            data={profile}
            unit="kW"
            height={220}
            series={(['critical', 'essential', 'deferrable'] as LoadClass[]).map((c) => ({
              key: c,
              label: c,
              color: CLASS_COLOR[c],
              type: 'area' as const,
              stackId: 'p',
              fillOpacity: 0.45,
            }))}
          />
        </div>
      </Card>
    </main>
  );
}
