import { BatteryCharging, Check, CloudSun, Factory, FlaskConical, Fuel, RotateCcw, Users, Wind } from 'lucide-react';
import { Fragment, useMemo, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Slider } from '@/components/ui/Controls';
import { PageHeader } from '@/components/layout/PageHeader';
import { runBacktest, type BacktestResult, type Kpis } from '@/sim/analytics';
import { DEFAULT_PLANT, applyPlantConfig, plantSummary, type PlantConfig } from '@/sim/plant';
import { useSim } from '@/state/SimulationContext';
import { SOURCE_COLORS } from '@/utils/colors';
import { fmt, money } from '@/utils/format';

const same = (a: PlantConfig, b: PlantConfig) => JSON.stringify(a) === JSON.stringify(b);

const ROWS: { label: string; k: (x: Kpis) => number; f: (v: number) => string; better: 'low' | 'high' }[] = [
  { label: 'Net energy cost', k: (x) => x.cost, f: money, better: 'low' },
  { label: 'CO₂ emitted', k: (x) => x.co2Kg / 1000, f: (v) => `${fmt(v, 1)} t`, better: 'low' },
  { label: 'Renewable fraction', k: (x) => x.renewableFraction * 100, f: (v) => `${fmt(v, 1)} %`, better: 'high' },
  { label: 'Self-sufficiency', k: (x) => x.selfSufficiency * 100, f: (v) => `${fmt(v, 1)} %`, better: 'high' },
  { label: 'Curtailed energy', k: (x) => x.curtailedKWh, f: (v) => `${fmt(v)} kWh`, better: 'low' },
  { label: 'Diesel fuel', k: (x) => x.dieselL, f: (v) => `${fmt(v)} L`, better: 'low' },
  { label: 'Unserved energy', k: (x) => x.unservedKWh, f: (v) => `${fmt(v)} kWh`, better: 'low' },
  { label: 'Battery cycles', k: (x) => x.batteryCycles, f: (v) => fmt(v, 1), better: 'low' },
];

export default function Config() {
  const { state: s, plant, applyPlant } = useSim();
  const [draft, setDraft] = useState<PlantConfig>(plant);
  const [cmp, setCmp] = useState<{ cur: BacktestResult; cand: BacktestResult } | null>(null);
  const [busy, setBusy] = useState(false);
  const dirty = !same(draft, plant);
  const sum = plantSummary(draft);
  const set = <K extends keyof PlantConfig>(k: K, v: PlantConfig[K]) => {
    setDraft((d) => ({ ...d, [k]: v }));
    setCmp(null);
  };
  const setPv = (i: number, v: number) => {
    const pv = [...draft.pvKWp] as PlantConfig['pvKWp'];
    pv[i] = v;
    set('pvKWp', pv);
  };

  const compare = () => {
    setBusy(true);
    window.setTimeout(() => {
      const opts = { days: 7, outage: { startH: 42, durationH: 6 } };
      setCmp({ cur: runBacktest(applyPlantConfig(s, plant), opts), cand: runBacktest(applyPlantConfig(s, draft), opts) });
      setBusy(false);
    }, 30);
  };

  const ratios = useMemo(
    () => [
      { l: 'Renewable capacity / peak load', v: (sum.pvKWp / draft.dcAcRatio + sum.windKW) / sum.peakLoadKW, f: (v: number) => `${fmt(v, 2)}×` },
      { l: 'Storage duration', v: draft.bessKWh / draft.bessKW, f: (v: number) => `${fmt(v, 1)} h` },
      { l: 'BESS power / peak load', v: draft.bessKW / sum.peakLoadKW, f: (v: number) => `${fmt(v * 100)} %` },
      { l: 'Firm backup (diesel) / peak', v: sum.dieselKW / sum.peakLoadKW, f: (v: number) => `${fmt(v * 100)} %` },
      { l: 'N-1 cover (diesel + BESS) / peak', v: ((draft.dieselUnits - 1) * draft.dieselKW + draft.bessKW) / sum.peakLoadKW, f: (v: number) => `${fmt(v * 100)} %` },
    ],
    [draft, sum],
  );

  return (
    <main className="page">
      <PageHeader
        actions={
          <>
            {dirty ? <Badge tone="warn">Unsaved changes</Badge> : <Badge tone="good">In service</Badge>}
            <button className="btn ghost" onClick={() => (setDraft({ ...DEFAULT_PLANT, pvKWp: [...DEFAULT_PLANT.pvKWp] }), setCmp(null))}>
              <RotateCcw size={14} /> Defaults
            </button>
            <button className="btn" disabled={!dirty} onClick={() => (setDraft(plant), setCmp(null))}>
              Discard
            </button>
            <button className="btn primary" disabled={!dirty} onClick={() => applyPlant(draft)}>
              <Check size={15} /> Apply to twin
            </button>
          </>
        }
      />

      <div className="grid cols-3">
        <Card title="Solar PV" icon={<CloudSun size={16} />} subtitle={`${fmt(sum.pvKWp)} kWp total · inverters sized at DC/AC ${draft.dcAcRatio.toFixed(2)}`}>
          <div className="stack" style={{ gap: 16 }}>
            {['Array A · Rooftop', 'Array B · Ground mount', 'Array C · Carport'].map((n, i) => (
              <Slider key={n} label={n} value={draft.pvKWp[i]} min={20} max={1200} step={10} display={`${draft.pvKWp[i]} kWp`} color={SOURCE_COLORS.pv} onChange={(v) => setPv(i, v)} />
            ))}
            <Slider label="DC/AC ratio" value={draft.dcAcRatio} min={1} max={1.5} step={0.01} display={draft.dcAcRatio.toFixed(2)} color={SOURCE_COLORS.pv} onChange={(v) => set('dcAcRatio', v)} />
          </div>
        </Card>
        <Card title="Wind" icon={<Wind size={16} />} subtitle={`${fmt(sum.windKW)} kW total`}>
          <div className="stack" style={{ gap: 16 }}>
            <Slider label="Turbines" value={draft.windTurbines} min={1} max={3} display={`${draft.windTurbines}`} color={SOURCE_COLORS.wind} onChange={(v) => set('windTurbines', v)} />
            <Slider label="Rating per turbine" value={draft.windRatedKW} min={50} max={500} step={10} display={`${draft.windRatedKW} kW`} color={SOURCE_COLORS.wind} onChange={(v) => set('windRatedKW', v)} />
          </div>
        </Card>
        <Card title="Battery storage" icon={<BatteryCharging size={16} />} subtitle={`${fmt(draft.bessKWh / draft.bessKW, 1)} h duration`}>
          <div className="stack" style={{ gap: 16 }}>
            <Slider label="Energy capacity" value={draft.bessKWh} min={200} max={4000} step={50} display={`${fmt(draft.bessKWh)} kWh`} color={SOURCE_COLORS.battery} onChange={(v) => set('bessKWh', v)} />
            <Slider label="PCS power" value={draft.bessKW} min={100} max={1500} step={25} display={`${fmt(draft.bessKW)} kW`} color={SOURCE_COLORS.battery} onChange={(v) => set('bessKW', v)} />
            <Slider label="Round-trip efficiency" value={Math.round(draft.bessRte * 100)} min={80} max={96} display={`${Math.round(draft.bessRte * 100)} %`} color={SOURCE_COLORS.battery} onChange={(v) => set('bessRte', v / 100)} />
          </div>
        </Card>
        <Card title="Diesel backup" icon={<Fuel size={16} />} subtitle={`${fmt(sum.dieselKW)} kW firm capacity`}>
          <div className="stack" style={{ gap: 16 }}>
            <Slider label="Gensets" value={draft.dieselUnits} min={1} max={3} display={`${draft.dieselUnits}`} color={SOURCE_COLORS.diesel} onChange={(v) => set('dieselUnits', v)} />
            <Slider label="Rating per genset" value={draft.dieselKW} min={100} max={800} step={25} display={`${draft.dieselKW} kW`} color={SOURCE_COLORS.diesel} onChange={(v) => set('dieselKW', v)} />
          </div>
        </Card>
        <Card title="Grid connection" icon={<Factory size={16} />} subtitle="Utility agreement limits at the point of common coupling">
          <div className="stack" style={{ gap: 16 }}>
            <Slider label="Import limit" value={draft.importLimitKW} min={0} max={2000} step={50} display={`${fmt(draft.importLimitKW)} kW`} color={SOURCE_COLORS.grid} onChange={(v) => set('importLimitKW', v)} />
            <Slider label="Export limit" value={draft.exportLimitKW} min={0} max={2000} step={50} display={`${fmt(draft.exportLimitKW)} kW`} color={SOURCE_COLORS.grid} onChange={(v) => set('exportLimitKW', v)} />
          </div>
        </Card>
        <Card title="Demand" icon={<Users size={16} />} subtitle={`Design peak ≈ ${fmt(sum.peakLoadKW)} kW across 6 feeders`}>
          <div className="stack" style={{ gap: 16 }}>
            <Slider label="Load growth" value={draft.loadScale} min={0.5} max={2.5} step={0.05} display={`×${draft.loadScale.toFixed(2)}`} onChange={(v) => set('loadScale', v)} />
            <dl className="kv">
              {ratios.map((r) => (
                <Fragment key={r.l}>
                  <dt>{r.l}</dt>
                  <dd>{r.f(r.v)}</dd>
                </Fragment>
              ))}
            </dl>
          </div>
        </Card>
      </div>

      <Card
        title="Sizing impact · 7-day comparison"
        icon={<FlaskConical size={16} />}
        subtitle="Backtests the in-service design and your draft under identical weather, including a 6-hour outage on day 2"
        actions={
          <button className="btn primary" onClick={compare} disabled={busy}>
            <FlaskConical size={14} /> {busy ? 'Simulating…' : 'Compare designs'}
          </button>
        }
        flush={!!cmp}
      >
        {!cmp ? (
          <div className="empty">
            {dirty ? 'Compare your draft against the design currently in service before applying it.' : 'Adjust the sliders above, then compare the new design against the one in service.'}
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Metric (7 days)</th>
                  <th className="num">In service</th>
                  <th className="num">Draft</th>
                  <th className="num">Change</th>
                </tr>
              </thead>
              <tbody>
                {ROWS.map((r) => {
                  const a = r.k(cmp.cur.kpis);
                  const b = r.k(cmp.cand.kpis);
                  const d = b - a;
                  const good = Math.abs(d) < 1e-6 ? null : r.better === 'low' ? d < 0 : d > 0;
                  return (
                    <tr key={r.label}>
                      <td>{r.label}</td>
                      <td className="num mono">{r.f(a)}</td>
                      <td className="num mono">{r.f(b)}</td>
                      <td className="num mono" style={{ color: good === null ? 'var(--text-muted)' : good ? 'var(--st-good)' : 'var(--st-crit)' }}>
                        {good === null ? '—' : `${d > 0 ? '+' : '−'}${r.f(Math.abs(d))}`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </main>
  );
}
