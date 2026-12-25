import { Activity, BatteryCharging, HeartPulse, Repeat, Settings2, Thermometer, Zap } from 'lucide-react';
import { BatteryHow } from '@/components/how/HowItWorks';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/layout/PageHeader';
import { Stat } from '@/components/ui/Stat';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Segmented, Slider, ToggleRow } from '@/components/ui/Controls';
import { RadialGauge } from '@/components/ui/RadialGauge';
import { Legend, TimeChart } from '@/components/charts/TimeChart';
import { batteryLimits } from '@/sim/models/battery';
import type { DispatchStrategy } from '@/sim/types';
import { patchAsset, setControl } from '@/state/actions';
import { useSim } from '@/state/SimulationContext';
import { SOURCE_COLORS } from '@/utils/colors';
import { fmt } from '@/utils/format';

const B = SOURCE_COLORS.battery;
const STRATEGIES: DispatchStrategy[] = ['self-consumption', 'cost-optimal', 'resilience'];
const STRATEGY_TEXT: Record<DispatchStrategy, string> = {
  'self-consumption': 'Store renewable surplus, discharge whenever load exceeds renewables (down to the reserve).',
  'cost-optimal': 'Charge from cheap off-peak grid power before 05:00 and discharge through the 17:00–21:00 tariff peak.',
  resilience: 'Hold at least 80 % SoC for outages; only the excess above that is cycled.',
};

export default function Storage() {
  const { state: s, history, update } = useSim();
  const b = s.batteries[0];
  const lim = batteryLimits(b, 60);
  const usable = Math.max(0, (b.soc - b.socMin) * b.capacityKWh);
  const autonomyH = s.flows.load > 0 ? usable / s.flows.load : 0;
  const modeTone = b.mode === 'charging' ? 'good' : b.mode === 'discharging' ? 'info' : 'idle';

  return (
    <main className="page">
      <PageHeader />
      <div className="grid cols-3">
        <Card title={b.name} icon={<BatteryCharging size={16} />} actions={<StatusBadge status={!b.enabled ? 'offline' : b.status === 'fault' ? 'fault' : 'online'} />}>
          <div className="stack" style={{ alignItems: 'center' }}>
            <RadialGauge
              value={b.soc}
              display={`${(b.soc * 100).toFixed(1)}%`}
              label="State of charge"
              color={b.soc < s.controls.reserveSoc ? 'var(--st-warn)' : B}
              marker={s.controls.reserveSoc}
              size={230}
            />
            <div className="row wrap" style={{ justifyContent: 'center' }}>
              <Badge tone={modeTone}>{b.mode === 'idle' ? 'Idle' : `${b.mode} ${fmt(Math.abs(b.powerKW))} kW`}</Badge>
              {b.gridForming ? <Badge tone="warn" live>Grid-forming V/f</Badge> : <Badge tone="idle">Grid-following P/Q</Badge>}
            </div>
            <div className="xs muted">Amber tick marks the outage reserve ({Math.round(s.controls.reserveSoc * 100)} %)</div>
          </div>
        </Card>
        <div className="span-2 grid cols-3" style={{ alignContent: 'start' }}>
          <Stat label="Power" icon={<Zap size={14} />} color={B} value={fmt(Math.abs(b.powerKW))} unit="kW" foot={`Limits: −${fmt(lim.maxCharge)} / +${fmt(lim.maxDischarge)} kW`} />
          <Stat label="Usable energy" icon={<BatteryCharging size={14} />} color={B} value={fmt(usable)} unit="kWh" foot={`of ${fmt(b.capacityKWh * (b.socMax - b.socMin))} kWh window`} />
          <Stat label="Autonomy" icon={<Activity size={14} />} color="var(--accent)" value={autonomyH.toFixed(1)} unit="h" foot={`At current load of ${fmt(s.flows.load)} kW`} />
          <Stat label="Cell temperature" icon={<Thermometer size={14} />} color="var(--st-warn)" value={b.temperature.toFixed(1)} unit="°C" foot="HVAC-conditioned container" />
          <Stat label="State of health" icon={<HeartPulse size={14} />} color="var(--st-good)" value={(b.soh * 100).toFixed(2)} unit="%" foot="LFP chemistry · 6,000-cycle rating" />
          <Stat label="Equivalent cycles" icon={<Repeat size={14} />} color="var(--text-secondary)" value={fmt(b.cycles, 1)} foot={`Round-trip η ${(b.roundTripEff * 100).toFixed(0)} %`} />
        </div>
      </div>

      <BatteryHow s={s} />

      <div className="grid cols-2">
        <Card title="State of charge" icon={<BatteryCharging size={16} />} subtitle="Dashed lines show the operating window and outage reserve">
          <TimeChart
            data={history}
            unit="%"
            digits={1}
            height={250}
            yDomain={[0, 100]}
            refLines={[
              { y: b.socMax * 100, label: 'max' },
              { y: s.controls.reserveSoc * 100, label: 'reserve', color: 'var(--st-warn)' },
              { y: b.socMin * 100, label: 'min', color: 'var(--st-crit)' },
            ]}
            series={[{ key: 'soc', label: 'SoC', color: B, type: 'area', fillOpacity: 0.2 }]}
          />
        </Card>
        <Card title="Charge / discharge power" icon={<Zap size={16} />} subtitle="Positive discharges into the bus, negative charges from it">
          <div className="stack">
            <Legend items={[{ label: 'Battery power', color: B }]} />
            <TimeChart
              data={history}
              unit="kW"
              height={226}
              refLines={[{ y: 0 }]}
              series={[{ key: 'battery', label: 'Battery power', color: B, type: 'area', fillOpacity: 0.25 }]}
            />
          </div>
        </Card>
      </div>

      <div className="grid cols-2">
        <Card title="Dispatch strategy" icon={<Settings2 size={16} />} subtitle="How the EMS uses the battery while grid-connected">
          <div className="stack">
            <Segmented options={STRATEGIES} value={s.controls.strategy} onChange={(v) => update(setControl('strategy', v))} />
            <p className="secondary small" style={{ margin: 0 }}>
              {STRATEGY_TEXT[s.controls.strategy]}
            </p>
            <Slider
              label="Outage reserve"
              value={Math.round(s.controls.reserveSoc * 100)}
              min={10}
              max={90}
              step={5}
              display={`${Math.round(s.controls.reserveSoc * 100)} %`}
              color="var(--st-warn)"
              onChange={(v) => update(setControl('reserveSoc', v / 100))}
            />
            <ToggleRow
              label="BESS in service"
              hint="Taking the battery out removes the primary grid-forming source"
              on={b.enabled}
              onChange={(v) => update(patchAsset('batteries', b.id, { enabled: v }))}
            />
          </div>
        </Card>
        <Card title="Specification & limits" icon={<Activity size={16} />}>
          <dl className="kv">
            <dt>Nameplate energy</dt>
            <dd>{fmt(b.capacityKWh)} kWh</dd>
            <dt>PCS rating</dt>
            <dd>
              {fmt(b.maxChargeKW)} kW / {fmt(b.maxDischargeKW)} kW
            </dd>
            <dt>SoC window</dt>
            <dd>
              {b.socMin * 100} – {b.socMax * 100} %
            </dd>
            <dt>Charge taper</dt>
            <dd>above 85 % SoC (CV phase)</dd>
            <dt>Discharge taper</dt>
            <dd>below 20 % SoC</dd>
            <dt>Energy charged today</dt>
            <dd>{fmt(s.today.batteryIn)} kWh</dd>
            <dt>Energy discharged today</dt>
            <dd>{fmt(s.today.batteryOut)} kWh</dd>
            <dt>Islanding role</dt>
            <dd>Primary grid-forming source</dd>
          </dl>
        </Card>
      </div>
    </main>
  );
}
