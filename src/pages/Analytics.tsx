import { Award, BarChart3, Download, FileText, Leaf, Play, PiggyBank, Printer, ShieldCheck, Sun, Wind } from 'lucide-react';
import { useCallback, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card } from '@/components/ui/Card';
import { Stat } from '@/components/ui/Stat';
import { Badge } from '@/components/ui/Badge';
import { Segmented, ToggleRow } from '@/components/ui/Controls';
import { Legend } from '@/components/charts/TimeChart';
import { PageHeader } from '@/components/layout/PageHeader';
import { computeKpis, runBacktest, type BacktestResult } from '@/sim/analytics';
import { SITE } from '@/sim/config';
import { formatDate, hourOfDay } from '@/sim/time';
import type { DispatchStrategy } from '@/sim/types';
import { useSim } from '@/state/SimulationContext';
import { CHART, SOURCE_COLORS } from '@/utils/colors';
import { fmt, money } from '@/utils/format';

const STRATEGIES: DispatchStrategy[] = ['self-consumption', 'cost-optimal', 'resilience'];
const DAYS = [3, 7, 14] as const;

const SERIES = [
  { key: 'pv', label: 'Solar PV', color: SOURCE_COLORS.pv },
  { key: 'wind', label: 'Wind', color: SOURCE_COLORS.wind },
  { key: 'batteryOut', label: 'Battery', color: SOURCE_COLORS.battery },
  { key: 'diesel', label: 'Diesel', color: SOURCE_COLORS.diesel },
  { key: 'gridImport', label: 'Grid import', color: SOURCE_COLORS.grid },
] as const;

function DailyEnergyChart({ result }: { result: BacktestResult }) {
  const data = result.daily.map((d) => ({
    name: `Day ${d.day + 1}`,
    pv: d.e.pv,
    wind: d.e.wind,
    batteryOut: d.e.batteryOut,
    diesel: d.e.diesel,
    gridImport: d.e.gridImport,
    load: d.e.load,
  }));
  return (
    <div style={{ width: '100%', height: 280 }}>
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }} barCategoryGap="22%">
          <CartesianGrid stroke={CHART.grid} vertical={false} />
          <XAxis dataKey="name" tick={{ fill: CHART.text, fontSize: 11 }} tickLine={false} axisLine={{ stroke: CHART.grid }} />
          <YAxis tick={{ fill: CHART.text, fontSize: 11 }} tickLine={false} axisLine={false} width={44} tickFormatter={(v: number) => fmt(v / 1000, 0)} />
          <Tooltip
            cursor={{ fill: 'rgba(99,130,190,0.08)' }}
            isAnimationActive={false}
            content={({ active, payload, label }) =>
              active && payload?.length ? (
                <div className="tt">
                  <div className="tt-title">{label}</div>
                  {SERIES.map((s) => (
                    <div className="tt-row" key={s.key}>
                      <span className="k">
                        <span className="legend-swatch" style={{ background: s.color }} />
                        {s.label}
                      </span>
                      <span className="v">{fmt(Number(payload[0].payload[s.key]))} kWh</span>
                    </div>
                  ))}
                  <div className="tt-row">
                    <span className="k">Load served</span>
                    <span className="v">{fmt(Number(payload[0].payload.load))} kWh</span>
                  </div>
                </div>
              ) : null
            }
          />
          {SERIES.map((s, i) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              stackId="e"
              fill={s.color}
              stroke="var(--surface-1)"
              strokeWidth={2}
              isAnimationActive={false}
              radius={i === SERIES.length - 1 ? [4, 4, 0, 0] : 0}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function Analytics() {
  const { state: s } = useSim();
  const [days, setDays] = useState<(typeof DAYS)[number]>(7);
  const [withOutage, setWithOutage] = useState(true);
  const [results, setResults] = useState<BacktestResult[] | null>(null);
  const [selected, setSelected] = useState<DispatchStrategy>(s.controls.strategy);
  const [busy, setBusy] = useState(false);

  const run = useCallback(() => {
    setBusy(true);
    // yield to the browser so the button state paints before the run
    window.setTimeout(() => {
      const outage = withOutage ? { startH: 42, durationH: 6 } : undefined;
      setResults(STRATEGIES.map((st) => runBacktest(s, { days, strategy: st, outage })));
      setBusy(false);
    }, 30);
  }, [s, days, withOutage]);

  const todayK = computeKpis(s.today, Math.max(0.25, hourOfDay(s.t)), s, 0);
  const sel = results?.find((r) => r.strategy === selected);
  const best = (f: (r: BacktestResult) => number, lowIsBetter = true) =>
    results ? results.reduce((a, r) => ((lowIsBetter ? f(r) < f(a) : f(r) > f(a)) ? r : a)).strategy : null;

  const exportCsv = () => {
    if (!sel) return;
    const head = ['day', 'load_kWh', 'pv_kWh', 'wind_kWh', 'battery_out_kWh', 'battery_in_kWh', 'grid_import_kWh', 'grid_export_kWh', 'diesel_kWh', 'fuel_L', 'cost_usd', 'co2_kg', 'peak_kW', 'min_soc_pct'];
    const rows = sel.daily.map((d) =>
      [d.day + 1, d.e.load, d.e.pv, d.e.wind, d.e.batteryOut, d.e.batteryIn, d.e.gridImport, d.e.gridExport, d.e.diesel, d.e.fuelL, d.e.cost, d.e.co2Kg, d.peakLoad, d.minSoc * 100].map((v) => (typeof v === 'number' ? v.toFixed(2) : v)),
    );
    const url = URL.createObjectURL(new Blob([[head, ...rows].map((r) => r.join(',')).join('\n')], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `gridtwin-${selected}-${days}d.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <main className="page">
      <PageHeader
        actions={
          <button className="btn" onClick={() => window.print()}>
            <Printer size={15} /> Print / save PDF
          </button>
        }
      />

      <div className="print-only report-head">
        <h1>GridTwin performance report</h1>
        <p>
          {SITE.name} · generated {formatDate(s.t)} · simulated data
        </p>
      </div>

      <Card title="Today so far" icon={<FileText size={16} />} subtitle={`${formatDate(s.t)} · since 00:00`}>
        <div className="grid cols-6">
          <Stat label="Renewable fraction" icon={<Leaf size={14} />} color={SOURCE_COLORS.wind} value={fmt(todayK.renewableFraction * 100)} unit="%" />
          <Stat label="Self-sufficiency" icon={<ShieldCheck size={14} />} color="var(--st-good)" value={fmt(todayK.selfSufficiency * 100)} unit="%" />
          <Stat label="CO₂ avoided" icon={<Leaf size={14} />} color="var(--st-good)" value={fmt(todayK.co2AvoidedKg / 1000, 2)} unit="t" foot={`vs ${fmt(todayK.baselineCo2Kg / 1000, 2)} t grid-only`} />
          <Stat label="Net cost" icon={<PiggyBank size={14} />} color="var(--accent)" value={money(todayK.cost)} foot={`Grid-only ≈ ${money(todayK.baselineCost)}`} />
          <Stat label="PV capacity factor" icon={<Sun size={14} />} color={SOURCE_COLORS.pv} value={fmt(todayK.pvCapacityFactor * 100, 1)} unit="%" />
          <Stat label="Wind capacity factor" icon={<Wind size={14} />} color={SOURCE_COLORS.wind} value={fmt(todayK.windCapacityFactor * 100, 1)} unit="%" />
        </div>
      </Card>

      <Card
        title="Multi-day backtest & strategy comparison"
        icon={<BarChart3 size={16} />}
        subtitle="Runs the twin forward from the next midnight under identical seeded weather, once per dispatch strategy. The live simulation is not affected."
        actions={
          <>
            <Segmented options={DAYS} value={days} onChange={setDays} format={(d) => `${d} days`} />
            <button className="btn primary" onClick={run} disabled={busy}>
              <Play size={14} /> {busy ? 'Running…' : results ? 'Re-run' : 'Run backtest'}
            </button>
          </>
        }
      >
        <div className="stack">
          <ToggleRow label="Include a 6-hour utility outage on day 2 (18:00–24:00)" hint="Tests resilience: islanding, diesel use and unserved energy" on={withOutage} onChange={setWithOutage} />
          {!results ? (
            <div className="empty">
              <BarChart3 size={28} />
              <p>Run the backtest to compare self-consumption, cost-optimal and resilience dispatch over {days} days.</p>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Strategy</th>
                    <th className="num">Net cost</th>
                    <th className="num">Savings vs grid-only</th>
                    <th className="num">CO₂</th>
                    <th className="num">Renewable fraction</th>
                    <th className="num">Self-sufficiency</th>
                    <th className="num">Battery cycles</th>
                    <th className="num">Diesel</th>
                    <th className="num">Unserved</th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((r) => {
                    const k = r.kpis;
                    const win = (b: string | null) => (b === r.strategy ? <Award size={13} className="ico-good" style={{ marginLeft: 4, verticalAlign: -2 }} /> : null);
                    return (
                      <tr key={r.strategy} onClick={() => setSelected(r.strategy)} style={{ cursor: 'pointer', background: r.strategy === selected ? 'rgba(63,167,245,0.08)' : undefined }}>
                        <td>
                          <span className="row">
                            <input type="radio" readOnly checked={r.strategy === selected} aria-label={`Show ${r.strategy}`} />
                            {r.strategy}
                            {r.strategy === s.controls.strategy && <Badge tone="info">live</Badge>}
                          </span>
                        </td>
                        <td className="num mono">
                          {money(k.cost)}
                          {win(best((x) => x.kpis.cost))}
                        </td>
                        <td className="num mono">{money(k.savings)}</td>
                        <td className="num mono">
                          {fmt(k.co2Kg / 1000, 1)} t{win(best((x) => x.kpis.co2Kg))}
                        </td>
                        <td className="num mono">
                          {fmt(k.renewableFraction * 100, 1)} %{win(best((x) => x.kpis.renewableFraction, false))}
                        </td>
                        <td className="num mono">{fmt(k.selfSufficiency * 100, 1)} %</td>
                        <td className="num mono">
                          {fmt(k.batteryCycles, 1)}
                          {win(best((x) => x.kpis.batteryCycles))}
                        </td>
                        <td className="num mono">{fmt(k.dieselL)} L</td>
                        <td className="num mono">
                          {fmt(k.unservedKWh)} kWh{win(best((x) => x.kpis.unservedKWh))}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Card>

      {sel && (
        <>
          <div className="grid cols-6">
            <Stat label={`Load · ${days} d`} color={SOURCE_COLORS.load} value={fmt(sel.kpis.loadKWh / 1000, 1)} unit="MWh" foot={`Reliability ${fmt(sel.kpis.reliability * 100, 2)} %`} />
            <Stat label="Renewables" color={SOURCE_COLORS.wind} value={fmt(sel.kpis.renewableKWh / 1000, 1)} unit="MWh" foot={`Curtailed ${fmt(sel.kpis.curtailedKWh)} kWh`} />
            <Stat label="CO₂ avoided" color="var(--st-good)" value={fmt(sel.kpis.co2AvoidedKg / 1000, 1)} unit="t" foot={`${fmt((sel.kpis.co2AvoidedKg / Math.max(1, sel.kpis.baselineCo2Kg)) * 100)} % below grid-only`} />
            <Stat label="Savings" color="var(--accent)" value={money(sel.kpis.savings)} foot={`Grid-only ${money(sel.kpis.baselineCost)}`} />
            <Stat label="PV CF" color={SOURCE_COLORS.pv} value={fmt(sel.kpis.pvCapacityFactor * 100, 1)} unit="%" foot="Capacity factor" />
            <Stat label="Wind CF" color={SOURCE_COLORS.wind} value={fmt(sel.kpis.windCapacityFactor * 100, 1)} unit="%" foot="Capacity factor" />
          </div>

          <Card
            title={`Daily energy supply · ${selected}`}
            icon={<BarChart3 size={16} />}
            subtitle="Energy delivered to the bus by source, per day (MWh)"
            actions={
              <button className="btn sm" onClick={exportCsv}>
                <Download size={14} /> CSV
              </button>
            }
          >
            <div className="stack">
              <Legend items={SERIES.map((x) => ({ label: x.label, color: x.color }))} />
              <DailyEnergyChart result={sel} />
            </div>
          </Card>

          <Card title="Daily ledger" icon={<FileText size={16} />} flush>
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Day</th>
                    <th className="num">Load</th>
                    <th className="num">Solar</th>
                    <th className="num">Wind</th>
                    <th className="num">Grid in / out</th>
                    <th className="num">Diesel</th>
                    <th className="num">Peak</th>
                    <th className="num">SoC range</th>
                    <th className="num">Islanded</th>
                    <th className="num">Cost</th>
                  </tr>
                </thead>
                <tbody>
                  {sel.daily.map((d) => (
                    <tr key={d.day}>
                      <td>Day {d.day + 1}</td>
                      <td className="num mono">{fmt(d.e.load)} kWh</td>
                      <td className="num mono">{fmt(d.e.pv)} kWh</td>
                      <td className="num mono">{fmt(d.e.wind)} kWh</td>
                      <td className="num mono">
                        {fmt(d.e.gridImport)} / {fmt(d.e.gridExport)}
                      </td>
                      <td className="num mono">{fmt(d.e.diesel)} kWh</td>
                      <td className="num mono">{fmt(d.peakLoad)} kW</td>
                      <td className="num mono">
                        {fmt(d.minSoc * 100)}–{fmt(d.maxSoc * 100)} %
                      </td>
                      <td className="num mono">{d.islandedH ? `${fmt(d.islandedH, 1)} h` : '—'}</td>
                      <td className="num mono">{money(d.e.cost)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </main>
  );
}
