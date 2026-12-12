import { AlertTriangle, BatteryCharging, CheckCircle2, CloudSun, Info, Lightbulb, LineChart, Target, Wind, XOctagon, Activity, PlugZap } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/layout/PageHeader';
import { Stat } from '@/components/ui/Stat';
import { Segmented } from '@/components/ui/Controls';
import { Legend, TimeChart } from '@/components/charts/TimeChart';
import { forecastError, generateForecast } from '@/sim/forecast';
import { DAY, dayIndex, formatClock } from '@/sim/time';
import { useSim } from '@/state/SimulationContext';
import { SOURCE_COLORS } from '@/utils/colors';
import { fmt, money } from '@/utils/format';

const HORIZONS = ['24 h', '48 h'] as const;
const ACTUAL = 'var(--text-primary)';

const xDay = (t: number) => `${dayIndex(t) > 0 ? `D${dayIndex(t) + 1} ` : ''}${formatClock(t)}`;

export default function Forecast() {
  const { state: s, history, dayAhead } = useSim();
  const [horizon, setHorizon] = useState<(typeof HORIZONS)[number]>('48 h');
  const hours = horizon === '24 h' ? 24 : 48;

  // re-issue the rolling forecast every 15 simulated minutes
  const issueKey = Math.floor(s.t / 900);
  const fc = useMemo(() => generateForecast(s, 48), [issueKey, s.overrides, s.controls, s.grid.available]);
  const pts = fc.points.filter((p) => p.lead <= hours);
  const sum = fc.summary24;

  // last 12 h of actuals followed by the forecast, on one time axis
  const past = history.filter((h) => h.t > s.t - 12 * 3600);
  type Row = { t: number; [k: string]: number | [number, number] | undefined };
  const merged: Row[] = [
    ...past.map((h) => ({ t: h.t, actualPv: h.pv, actualWind: h.wind, actualLoad: h.load, actualSoc: h.soc, actualGrid: h.grid })),
    ...pts.map((p) => ({
      t: p.t,
      pv: p.pv,
      pvBand: p.pvBand,
      wind: p.wind,
      windBand: p.windBand,
      load: p.load,
      loadBand: p.loadBand,
      net: p.net,
      soc: p.soc,
      grid: p.grid,
      battery: p.battery,
    })),
  ];
  const now = [{ x: s.t, label: 'now' }];

  const acc = useMemo(() => forecastError(dayAhead, history), [dayAhead, history]);
  const accData = useMemo(() => {
    const today = history.filter((h) => h.t >= dayAhead.issuedAt && h.t <= dayAhead.issuedAt + DAY);
    return [
      ...dayAhead.points.filter((p) => p.lead <= 24).map((p) => ({ t: p.t, fPv: p.pv, fLoad: p.load, band: p.pvBand })),
      ...today.map((h) => ({ t: h.t, aPv: h.pv, aLoad: h.load })),
    ].sort((a, b) => a.t - b.t);
  }, [dayAhead, history]);

  return (
    <main className="page">
      <PageHeader
        description="Rolling probabilistic forecast, re-issued every 15 simulated minutes from the clear-sky model, current weather anomalies and feeder load profiles. Shaded bands are P10–P90; storage and grid trajectories follow the EMS dispatch rules."
        actions={<Segmented options={HORIZONS} value={horizon} onChange={setHorizon} />}
      />

      <div className="grid cols-6">
        <Stat label="Solar · next 24 h" icon={<CloudSun size={14} />} color={SOURCE_COLORS.pv} value={fmt(sum.pvKWh[1] / 1000, 2)} unit="MWh" foot={`P10–P90 ${fmt(sum.pvKWh[0] / 1000, 2)}–${fmt(sum.pvKWh[2] / 1000, 2)} MWh`} />
        <Stat label="Wind · next 24 h" icon={<Wind size={14} />} color={SOURCE_COLORS.wind} value={fmt(sum.windKWh[1] / 1000, 2)} unit="MWh" foot={`P10–P90 ${fmt(sum.windKWh[0] / 1000, 2)}–${fmt(sum.windKWh[2] / 1000, 2)} MWh`} />
        <Stat label="Load · next 24 h" icon={<Activity size={14} />} color={SOURCE_COLORS.load} value={fmt(sum.loadKWh / 1000, 2)} unit="MWh" foot={`Peak net ${fmt(sum.peakNet.kw)} kW at ${formatClock(sum.peakNet.t)}`} />
        <Stat label="Renewable fraction" icon={<Target size={14} />} color={SOURCE_COLORS.wind} value={fmt(sum.renewableFraction * 100)} unit="%" foot={`${fmt(sum.curtailedKWh)} kWh curtailment expected`} />
        <Stat label="Minimum SoC" icon={<BatteryCharging size={14} />} color={SOURCE_COLORS.battery} value={fmt(sum.minSoc.soc)} unit="%" foot={`Around ${formatClock(sum.minSoc.t)}`} />
        <Stat label="Grid import" icon={<PlugZap size={14} />} color={SOURCE_COLORS.grid} value={fmt(sum.importKWh)} unit="kWh" foot={`≈ ${money(sum.cost)} · export ${fmt(sum.exportKWh)} kWh`} />
      </div>

      <div className="grid cols-2">
        <Card title="Solar PV forecast" icon={<CloudSun size={16} />} subtitle={`Issued ${formatClock(fc.issuedAt)} · 15-min resolution`}>
          <div className="stack">
            <Legend
              items={[
                { label: 'Actual', color: ACTUAL, line: true },
                { label: 'Forecast P50', color: SOURCE_COLORS.pv, line: true, dashed: true },
                { label: 'P10–P90', color: SOURCE_COLORS.pv },
              ]}
            />
            <TimeChart
              data={merged}
              unit="kW"
              height={250}
              xFormatter={xDay}
              refX={now}
              series={[
                { key: 'pvBand', label: 'P10–P90', color: SOURCE_COLORS.pv, type: 'area', fillOpacity: 0.18, width: 0 },
                { key: 'pv', label: 'Forecast', color: SOURCE_COLORS.pv, dashed: true },
                { key: 'actualPv', label: 'Actual', color: ACTUAL, width: 1.6 },
              ]}
            />
          </div>
        </Card>
        <Card title="Wind forecast" icon={<Wind size={16} />} subtitle="Wind anomaly persistence decaying to climatology">
          <div className="stack">
            <Legend
              items={[
                { label: 'Actual', color: ACTUAL, line: true },
                { label: 'Forecast P50', color: SOURCE_COLORS.wind, line: true, dashed: true },
                { label: 'P10–P90', color: SOURCE_COLORS.wind },
              ]}
            />
            <TimeChart
              data={merged}
              unit="kW"
              height={250}
              xFormatter={xDay}
              refX={now}
              series={[
                { key: 'windBand', label: 'P10–P90', color: SOURCE_COLORS.wind, type: 'area', fillOpacity: 0.18, width: 0 },
                { key: 'wind', label: 'Forecast', color: SOURCE_COLORS.wind, dashed: true },
                { key: 'actualWind', label: 'Actual', color: ACTUAL, width: 1.6 },
              ]}
            />
          </div>
        </Card>
      </div>

      <div className="grid cols-2">
        <Card title="Load & net load forecast" icon={<Activity size={16} />} subtitle="Net load = demand − solar − wind; negative means surplus">
          <div className="stack">
            <Legend
              items={[
                { label: 'Actual load', color: ACTUAL, line: true },
                { label: 'Load P50', color: 'var(--text-secondary)', line: true, dashed: true },
                { label: 'Load P10–P90', color: 'var(--text-secondary)' },
                { label: 'Net load', color: SOURCE_COLORS.grid, line: true },
              ]}
            />
            <TimeChart
              data={merged}
              unit="kW"
              height={250}
              xFormatter={xDay}
              refX={now}
              refLines={[{ y: 0 }]}
              series={[
                { key: 'loadBand', label: 'P10–P90', color: 'var(--text-secondary)', type: 'area', fillOpacity: 0.15, width: 0 },
                { key: 'load', label: 'Load forecast', color: 'var(--text-secondary)', dashed: true },
                { key: 'net', label: 'Net load', color: SOURCE_COLORS.grid },
                { key: 'actualLoad', label: 'Actual load', color: ACTUAL, width: 1.6 },
              ]}
            />
          </div>
        </Card>
        <Card title="Projected battery state of charge" icon={<BatteryCharging size={16} />} subtitle={`Strategy: ${s.controls.strategy} · reserve ${Math.round(s.controls.reserveSoc * 100)} %`}>
          <div className="stack">
            <Legend
              items={[
                { label: 'Actual', color: ACTUAL, line: true },
                { label: 'Projected', color: SOURCE_COLORS.battery, line: true, dashed: true },
              ]}
            />
            <TimeChart
              data={merged}
              unit="%"
              height={250}
              yDomain={[0, 100]}
              xFormatter={xDay}
              refX={now}
              refLines={[{ y: s.controls.reserveSoc * 100, label: 'reserve', color: 'var(--st-warn)' }]}
              series={[
                { key: 'soc', label: 'Projected', color: SOURCE_COLORS.battery, dashed: true },
                { key: 'actualSoc', label: 'Actual', color: ACTUAL, width: 1.6 },
              ]}
            />
          </div>
        </Card>
      </div>

      <div className="grid cols-3">
        <Card className="span-2" title="Projected grid exchange" icon={<PlugZap size={16} />} subtitle="Positive is import, negative is export">
          <TimeChart
            data={merged}
            unit="kW"
            height={220}
            xFormatter={xDay}
            refX={now}
            refLines={[{ y: 0 }]}
            series={[
              { key: 'grid', label: 'Projected', color: SOURCE_COLORS.grid, type: 'area', fillOpacity: 0.2, dashed: true },
              { key: 'actualGrid', label: 'Actual', color: ACTUAL, width: 1.6 },
            ]}
          />
        </Card>
        <Card title="EMS advisories" icon={<Lightbulb size={16} />} subtitle="Derived from the next 24 hours">
          <div className="stack">
            {fc.advisories.map((a, i) => {
              const Icon = a.tone === 'good' ? CheckCircle2 : a.tone === 'warn' ? AlertTriangle : a.tone === 'crit' ? XOctagon : Info;
              return (
                <div key={i} className="row" style={{ alignItems: 'flex-start', gap: 10 }}>
                  <Icon size={16} className={`ico-${a.tone}`} style={{ flex: 'none', marginTop: 2 }} />
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{a.title}</div>
                    <div className="small secondary">{a.text}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      <Card
        title="Day-ahead forecast accuracy"
        icon={<LineChart size={16} />}
        subtitle={`Forecast issued at 00:00 on day ${dayIndex(dayAhead.issuedAt) + 1}, scored against measured values as the day unfolds`}
      >
        <div className="grid cols-3">
          <div className="span-2 stack">
            <Legend
              items={[
                { label: 'Measured PV', color: ACTUAL, line: true },
                { label: 'Day-ahead PV', color: SOURCE_COLORS.pv, line: true, dashed: true },
                { label: 'Measured load', color: 'var(--st-idle)', line: true },
                { label: 'Day-ahead load', color: 'var(--st-idle)', line: true, dashed: true },
              ]}
            />
            <TimeChart
              data={accData}
              unit="kW"
              height={230}
              refX={now}
              series={[
                { key: 'band', label: 'PV P10–P90', color: SOURCE_COLORS.pv, type: 'area', fillOpacity: 0.12, width: 0, hideInTooltip: true },
                { key: 'fPv', label: 'Day-ahead PV', color: SOURCE_COLORS.pv, dashed: true },
                { key: 'aPv', label: 'Measured PV', color: ACTUAL, width: 1.6 },
                { key: 'fLoad', label: 'Day-ahead load', color: 'var(--st-idle)', dashed: true },
                { key: 'aLoad', label: 'Measured load', color: 'var(--st-idle)', width: 1.6 },
              ]}
            />
          </div>
          <dl className="kv" style={{ alignContent: 'start', fontSize: 14, gap: '12px 16px' }}>
            {acc ? (
              <>
                <dt>Samples scored</dt>
                <dd>{acc.n}</dd>
                <dt>PV mean abs. error</dt>
                <dd>{fmt(acc.pvMAE, 1)} kW</dd>
                <dt>PV normalised MAE</dt>
                <dd>{fmt(acc.pvNMAE * 100, 1)} %</dd>
                <dt>PV bias</dt>
                <dd>
                  {acc.pvBias >= 0 ? '+' : ''}
                  {fmt(acc.pvBias, 1)} kW
                </dd>
                <dt>Wind mean abs. error</dt>
                <dd>{fmt(acc.windMAE, 1)} kW</dd>
                <dt>Load MAE</dt>
                <dd>{fmt(acc.loadMAE, 1)} kW</dd>
                <dt>Load MAPE</dt>
                <dd>{fmt(acc.loadMAPE * 100, 1)} %</dd>
              </>
            ) : (
              <>
                <dt>Waiting for measurements</dt>
                <dd>—</dd>
              </>
            )}
          </dl>
        </div>
      </Card>
    </main>
  );
}
