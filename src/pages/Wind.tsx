import { Fan, Gauge, TrendingUp, Wind as WindIcon, Zap } from 'lucide-react';
import { useMemo } from 'react';
import { WindHow } from '@/components/how/HowItWorks';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/layout/PageHeader';
import { Stat } from '@/components/ui/Stat';
import { StatusBadge } from '@/components/ui/Badge';
import { Meter, Switch } from '@/components/ui/Controls';
import { Legend, TimeChart } from '@/components/charts/TimeChart';
import { XYChart } from '@/components/charts/XYChart';
import { windPowerCurve } from '@/sim/models/wind';
import { hourOfDay } from '@/sim/time';
import { patchAsset } from '@/state/actions';
import { useSim } from '@/state/SimulationContext';
import { TurbineGlyph } from '@/components/site/TurbineGlyph';
import { SOURCE_COLORS } from '@/utils/colors';
import { fmt } from '@/utils/format';

const W = SOURCE_COLORS.wind;

export default function Wind() {
  const { state: s, history, update } = useSim();
  const rated = s.turbines.reduce((a, t) => a + t.ratedKW, 0);
  const t0 = s.turbines[0];
  const curve = useMemo(() => Array.from({ length: 121 }, (_, k) => ({ x: k * 0.25, y: windPowerCurve(k * 0.25, t0) })), [t0]);
  const cf = s.today.wind / (rated * Math.max(0.25, hourOfDay(s.t)));
  const v = s.weather.windSpeed;
  const regime = v < t0.cutIn ? 'Below cut-in' : v < t0.ratedSpeed ? 'Partial load (MPPT)' : v < t0.cutOut ? 'Rated (pitch regulated)' : 'Storm shutdown';

  return (
    <main className="page">
      <PageHeader />
      <div className="grid cols-5">
        <Stat label="Wind output" icon={<Zap size={14} />} color={W} value={fmt(s.flows.wind)} unit="kW" foot={`${fmt((s.flows.wind / rated) * 100)} % of ${rated} kW`} />
        <Stat label="Hub wind speed" icon={<WindIcon size={14} />} color={W} value={v.toFixed(1)} unit="m/s" foot={s.overrides.windSpeed !== null ? 'Manual override active' : regime} />
        <Stat label="Rotor speed" icon={<Fan size={14} />} color="var(--text-secondary)" value={fmt(t0.rotorRpm, 1)} unit="rpm" foot="Variable speed · tip-speed ratio 7" />
        <Stat label="Energy today" icon={<TrendingUp size={14} />} color={W} value={fmt(s.today.wind)} unit="kWh" foot={`Capacity factor ${fmt(cf * 100)} %`} />
        <Stat label="Operating regime" icon={<Gauge size={14} />} color={v >= t0.cutOut ? 'var(--st-warn)' : W} value={v >= t0.cutOut ? 'Parked' : v < t0.cutIn ? 'Idle' : 'Generating'} foot={`Cut-in ${t0.cutIn} · rated ${t0.ratedSpeed} · cut-out ${t0.cutOut} m/s`} />
      </div>

      <WindHow s={s} />

      <div className="grid cols-2">
        <Card title="Power curve" icon={<Gauge size={16} />} subtitle="Manufacturer curve (cubic region to rated, flat to cut-out) with live operating points">
          <XYChart
            data={curve}
            color={W}
            xLabel="Wind speed (m/s)"
            xUnit="m/s"
            yLabel="Power kW"
            yUnit="kW"
            xDigits={1}
            points={s.turbines.map((t) => ({ x: Math.min(30, t.windSpeed), y: t.powerKW, label: t.id.toUpperCase() }))}
          />
        </Card>
        <Card title="Wind resource" icon={<WindIcon size={16} />} subtitle="Hub-height wind speed: Ornstein–Uhlenbeck turbulence around a diurnal climatology">
          <TimeChart
            data={history}
            unit="m/s"
            digits={1}
            height={240}
            yDomain={[0, (m: number) => Math.max(14, Math.ceil(m + 1))]}
            refLines={[
              { y: t0.cutIn, label: 'cut-in' },
              { y: t0.ratedSpeed, label: 'rated' },
              { y: t0.cutOut, label: 'cut-out', color: 'var(--st-crit)' },
            ]}
            series={[{ key: 'windSpeed', label: 'Wind speed', color: W, type: 'area', fillOpacity: 0.15 }]}
          />
        </Card>
      </div>

      <Card title="Wind generation" icon={<Zap size={16} />} subtitle="Combined output of both turbines">
        <div className="stack">
          <Legend items={[{ label: 'Wind output', color: W }]} />
          <TimeChart data={history} unit="kW" height={220} series={[{ key: 'wind', label: 'Wind output', color: W, type: 'area', fillOpacity: 0.35 }]} />
        </div>
      </Card>

      <div className="grid cols-2">
        {s.turbines.map((t) => (
          <Card
            key={t.id}
            title={t.name}
            icon={<Fan size={16} />}
            actions={
              <>
                <StatusBadge status={t.status} label={t.status === 'stopped' ? 'High-wind stop' : undefined} />
                <Switch on={t.enabled} label={`${t.name} in service`} onChange={(v) => update(patchAsset('turbines', t.id, { enabled: v }))} />
              </>
            }
          >
            <div className="stack">
              <div className="row between">
                <div className="row" style={{ gap: 14 }}>
                  <TurbineGlyph rpm={t.status === 'stopped' || !t.enabled ? 0 : t.rotorRpm} size={56} />
                  <span className="stat-value" style={{ fontSize: 24 }}>
                    {fmt(t.powerKW, 1)}
                    <span className="unit">kW</span>
                  </span>
                </div>
                <span className="mono secondary small">{fmt((t.powerKW / t.ratedKW) * 100)} % of rated</span>
              </div>
              <Meter value={t.powerKW / t.ratedKW} color={W} label="Turbine output" />
              <dl className="kv">
                <dt>Local wind speed</dt>
                <dd>{t.windSpeed.toFixed(1)} m/s</dd>
                <dt>Rotor speed</dt>
                <dd>{fmt(t.rotorRpm, 1)} rpm</dd>
                <dt>Rotor diameter</dt>
                <dd>{t.rotorDiameter} m</dd>
                <dt>Available power</dt>
                <dd>{fmt(t.availableKW, 1)} kW</dd>
                <dt>Curtailed</dt>
                <dd>{fmt(Math.max(0, t.availableKW - t.powerKW), 1)} kW</dd>
                <dt>Wake / position loss</dt>
                <dd>{t.id.endsWith('2') ? '6 %' : '0 %'}</dd>
              </dl>
            </div>
          </Card>
        ))}
      </div>
    </main>
  );
}
