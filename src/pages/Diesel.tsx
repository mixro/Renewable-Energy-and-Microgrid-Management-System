import { Droplet, Fuel, Gauge, Power, Timer, Zap } from 'lucide-react';
import { DieselHow } from '@/components/how/HowItWorks';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/layout/PageHeader';
import { Stat } from '@/components/ui/Stat';
import { Badge, type Tone } from '@/components/ui/Badge';
import { Meter, Segmented, Switch, ToggleRow } from '@/components/ui/Controls';
import { Legend, TimeChart } from '@/components/charts/TimeChart';
import { dieselSFC } from '@/sim/models/diesel';
import type { DieselControl, DieselState } from '@/sim/types';
import { patchAsset, setControl } from '@/state/actions';
import { useSim } from '@/state/SimulationContext';
import { SOURCE_COLORS } from '@/utils/colors';
import { fmt } from '@/utils/format';
import { formatDuration } from '@/sim/time';

const D = SOURCE_COLORS.diesel;
const STATE_TONE: Record<DieselState, Tone> = { off: 'idle', starting: 'warn', running: 'good', cooldown: 'info', fault: 'crit' };
const CONTROLS: DieselControl[] = ['auto', 'manual-on', 'manual-off'];

export default function Diesel() {
  const { state: s, history, update } = useSim();
  const running = s.diesels.filter((d) => d.state === 'running');
  const fuel = s.diesels.reduce((a, d) => a + d.fuelL, 0);
  const tank = s.diesels.reduce((a, d) => a + d.tankL, 0);
  const rate = s.diesels.reduce((a, d) => a + d.fuelRateLph, 0);

  return (
    <main className="page">
      <PageHeader />
      <div className="grid cols-5">
        <Stat label="Diesel output" icon={<Zap size={14} />} color={D} value={fmt(s.flows.diesel)} unit="kW" foot={`${running.length} of ${s.diesels.length} sets running`} />
        <Stat label="Fuel burn" icon={<Droplet size={14} />} color={D} value={fmt(rate, 1)} unit="L/h" foot={s.flows.diesel > 0 ? `${(rate / s.flows.diesel).toFixed(3)} L/kWh` : 'No sets on load'} />
        <Stat label="Fuel in tanks" icon={<Fuel size={14} />} color="var(--text-secondary)" value={fmt(fuel)} unit="L" foot={`${fmt((fuel / tank) * 100)} % · ${rate > 0 ? `≈${fmt(fuel / rate)} h at current burn` : 'sets in standby'}`} />
        <Stat label="Fuel used today" icon={<Gauge size={14} />} color="var(--text-secondary)" value={fmt(s.today.fuelL, 1)} unit="L" foot={`${fmt(s.today.diesel)} kWh generated`} />
        <Stat label="Auto-start" icon={<Power size={14} />} color={s.controls.dieselAutoStart ? 'var(--st-good)' : 'var(--st-idle)'} value={s.controls.dieselAutoStart ? 'Armed' : 'Disabled'} foot="Starts on low SoC, deficit or black start" />
      </div>

      <DieselHow s={s} />

      <div className="grid cols-2">
        {s.diesels.map((d) => (
          <Card
            key={d.id}
            title={d.name}
            icon={<Fuel size={16} />}
            actions={
              <>
                <Badge tone={STATE_TONE[d.state]} live={d.state === 'running' || d.state === 'starting'}>
                  {d.state}
                </Badge>
                <Switch on={d.enabled} label={`${d.name} available`} onChange={(v) => update(patchAsset('diesels', d.id, { enabled: v }))} />
              </>
            }
          >
            <div className="stack">
              <div className="row between">
                <span className="stat-value" style={{ fontSize: 24 }}>
                  {fmt(d.powerKW, 1)}
                  <span className="unit">kW</span>
                </span>
                <Segmented options={CONTROLS} value={d.control} onChange={(v) => update(patchAsset('diesels', d.id, { control: v }))} />
              </div>
              <div className="stack" style={{ gap: 6 }}>
                <div className="row between xs muted">
                  <span>Loading</span>
                  <span className="mono">{fmt((d.powerKW / d.ratedKW) * 100)} % (min {d.minLoadPct * 100} %)</span>
                </div>
                <Meter value={d.powerKW / d.ratedKW} color={D} label="Genset loading" />
                <div className="row between xs muted">
                  <span>Fuel tank</span>
                  <span className="mono">
                    {fmt(d.fuelL)} / {fmt(d.tankL)} L
                  </span>
                </div>
                <Meter value={d.fuelL / d.tankL} color={d.fuelL / d.tankL < 0.2 ? 'var(--st-crit)' : 'var(--st-idle)'} label="Fuel level" />
              </div>
              <dl className="kv">
                <dt>Fuel rate</dt>
                <dd>{fmt(d.fuelRateLph, 1)} L/h</dd>
                <dt>Specific consumption</dt>
                <dd>{d.powerKW > 0 ? `${dieselSFC(d.powerKW / d.ratedKW, d.ratedKW).toFixed(3)} L/kWh` : '—'}</dd>
                <dt>Run hours</dt>
                <dd>{fmt(d.runHours, 1)} h</dd>
                <dt>In current state for</dt>
                <dd>{formatDuration(d.stateTimerS)}</dd>
                <dt>Start-up / min run</dt>
                <dd>
                  {d.startupDelayS} s / {d.minRunS / 60} min
                </dd>
              </dl>
              <button className="btn sm" onClick={() => update(patchAsset('diesels', d.id, { fuelL: d.tankL, state: d.state === 'fault' ? 'off' : d.state }))}>
                <Fuel size={14} /> Refuel to {fmt(d.tankL)} L
              </button>
            </div>
          </Card>
        ))}
      </div>

      <div className="grid cols-3">
        <Card className="span-2" title="Diesel generation" icon={<Zap size={16} />} subtitle="Gensets only run when storage and renewables cannot carry the load">
          <div className="stack">
            <Legend items={[{ label: 'Diesel output', color: D }]} />
            <TimeChart data={history} unit="kW" height={230} yDomain={[0, (m: number) => Math.max(m, 300)]} series={[{ key: 'diesel', label: 'Diesel', color: D, type: 'area', fillOpacity: 0.35 }]} />
          </div>
        </Card>
        <Card title="Automatic start logic" icon={<Timer size={16} />}>
          <div className="stack">
            <ToggleRow label="Auto-start armed" on={s.controls.dieselAutoStart} onChange={(v) => update(setControl('dieselAutoStart', v))} />
            <ol className="small secondary" style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 6 }}>
              <li>Islanded and BESS SoC below the reserve ({Math.round(s.controls.reserveSoc * 100)} %).</li>
              <li>Islanded deficit larger than the BESS discharge limit.</li>
              <li>No grid-forming source: black start of the bus.</li>
              <li>Grid-connected demand above the import limit (peak shaving).</li>
            </ol>
            <p className="xs muted" style={{ margin: 0 }}>
              A second set starts when one cannot carry the deficit. Sets stop after the 30-minute minimum run once SoC recovers 25 points above the reserve.
            </p>
          </div>
        </Card>
      </div>
    </main>
  );
}
