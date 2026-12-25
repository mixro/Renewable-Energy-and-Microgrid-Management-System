import { Cpu, Gauge, Sun, Thermometer, TrendingUp, Zap, CloudSun, Scissors } from 'lucide-react';
import { useMemo } from 'react';
import { SolarHow } from '@/components/how/HowItWorks';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/layout/PageHeader';
import { Stat } from '@/components/ui/Stat';
import { StatusBadge } from '@/components/ui/Badge';
import { Meter, Switch } from '@/components/ui/Controls';
import { Legend, TimeChart } from '@/components/charts/TimeChart';
import { XYChart } from '@/components/charts/XYChart';
import { inverterEfficiency } from '@/sim/models/inverter';
import { hourOfDay } from '@/sim/time';
import { patchAsset } from '@/state/actions';
import { useSim } from '@/state/SimulationContext';
import { SOURCE_COLORS } from '@/utils/colors';
import { fmt } from '@/utils/format';

const PV = SOURCE_COLORS.pv;

export default function Solar() {
  const { state: s, history, update } = useSim();
  const kWp = s.pvArrays.reduce((a, p) => a + p.ratedKWp, 0);
  const dc = s.pvArrays.reduce((a, p) => a + p.dcPowerKW, 0);
  const ac = s.flows.pv;
  const eff = dc > 1 ? (ac + s.inverters.reduce((a, i) => a + i.curtailedKW, 0)) / dc : 0;
  const avgCell = s.pvArrays.reduce((a, p) => a + p.cellTemp, 0) / s.pvArrays.length;
  const hoursToday = Math.max(0.25, hourOfDay(s.t));
  const yieldToday = s.today.pv / kWp; // kWh/kWp
  const clipping = s.inverters.reduce((a, i) => a + i.clippingKW, 0);
  const curtailed = s.inverters.reduce((a, i) => a + i.curtailedKW, 0);

  const effCurve = useMemo(
    () => Array.from({ length: 53 }, (_, k) => ({ x: 4 + k * 2, y: inverterEfficiency((4 + k * 2) / 100, 0.982) * 100 })),
    [],
  );

  return (
    <main className="page">
      <PageHeader />
      <div className="grid cols-6">
        <Stat label="AC output" icon={<Zap size={14} />} color={PV} value={fmt(ac)} unit="kW" foot={`${fmt((ac / kWp) * 100)} % of ${kWp} kWp`} />
        <Stat label="Irradiance" icon={<Sun size={14} />} color={PV} value={fmt(s.weather.irradiance)} unit="W/m²" foot={`Clear sky ${fmt(s.weather.clearSky)} W/m² · sun ${fmt(Math.max(0, s.weather.sunElevation))}°`} />
        <Stat label="Cloud cover" icon={<CloudSun size={14} />} color="var(--text-secondary)" value={fmt(s.weather.cloudCover * 100)} unit="%" foot={s.overrides.cloudCover !== null ? 'Manual override active' : 'Stochastic weather model'} />
        <Stat label="Cell temperature" icon={<Thermometer size={14} />} color="var(--st-warn)" value={avgCell.toFixed(1)} unit="°C" foot={`Ambient ${s.weather.ambientTemp.toFixed(1)} °C · −0.35 %/°C`} />
        <Stat label="Conversion η" icon={<Cpu size={14} />} color="var(--accent)" value={eff ? (eff * 100).toFixed(1) : '—'} unit={eff ? '%' : undefined} foot={`DC ${fmt(dc)} kW → AC ${fmt(ac)} kW`} />
        <Stat label="Specific yield" icon={<TrendingUp size={14} />} color={PV} value={yieldToday.toFixed(2)} unit="kWh/kWp" foot={`${fmt(s.today.pv)} kWh today · CF ${fmt((yieldToday / hoursToday) * 100)} %`} />
      </div>

      <SolarHow s={s} />

      <div className="grid cols-2">
        <Card title="Solar resource" icon={<Sun size={16} />} subtitle="Measured plane irradiance against the clear-sky envelope: the gap is cloud loss">
          <div className="stack">
            <Legend
              items={[
                { label: 'Measured GHI', color: PV, line: true },
                { label: 'Clear-sky GHI', color: 'var(--st-idle)', line: true, dashed: true },
              ]}
            />
            <TimeChart
              data={history}
              unit="W/m²"
              height={250}
              series={[
                { key: 'clearSky', label: 'Clear sky', color: 'var(--st-idle)', dashed: true, width: 1.5 },
                { key: 'irradiance', label: 'Measured', color: PV, type: 'area', fillOpacity: 0.18 },
              ]}
            />
          </div>
        </Card>
        <Card title="PV generation" icon={<Zap size={16} />} subtitle="AC power delivered to the bus, with renewable curtailment shaded">
          <div className="stack">
            <Legend
              items={[
                { label: 'PV AC output', color: PV },
                { label: 'Curtailed (PV + wind)', color: 'var(--st-warn)' },
              ]}
            />
            <TimeChart
              data={history}
              unit="kW"
              height={250}
              series={[
                { key: 'pv', label: 'PV output', color: PV, type: 'area', stackId: 'a', fillOpacity: 0.4 },
                { key: 'curtailed', label: 'Curtailed', color: 'var(--st-warn)', type: 'area', stackId: 'a', fillOpacity: 0.15 },
              ]}
            />
          </div>
        </Card>
      </div>

      <Card title="PV arrays" icon={<Sun size={16} />} subtitle="Each array feeds a dedicated inverter through DC combiner boxes" flush>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Array</th>
                <th className="num">Rated</th>
                <th className="num">Modules</th>
                <th className="num">POA irradiance</th>
                <th className="num">Cell temp</th>
                <th className="num">DC power</th>
                <th style={{ width: 160 }}>Output vs rated</th>
                <th>Status</th>
                <th>In service</th>
              </tr>
            </thead>
            <tbody>
              {s.pvArrays.map((a) => (
                <tr key={a.id}>
                  <td>{a.name}</td>
                  <td className="num mono">{a.ratedKWp} kWp</td>
                  <td className="num mono">{a.modules.toLocaleString()} × 550 W</td>
                  <td className="num mono">{fmt(a.poaIrradiance)} W/m²</td>
                  <td className="num mono">{a.cellTemp.toFixed(1)} °C</td>
                  <td className="num mono">{fmt(a.dcPowerKW, 1)} kW</td>
                  <td>
                    <Meter value={a.dcPowerKW / a.ratedKWp} color={PV} label={`${a.name} output`} />
                  </td>
                  <td>
                    <StatusBadge status={a.status} />
                  </td>
                  <td>
                    <Switch on={a.enabled} label={`${a.name} in service`} onChange={(v) => update(patchAsset('pvArrays', a.id, { enabled: v }))} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid cols-3">
        {s.inverters.map((inv) => (
          <Card
            key={inv.id}
            title={inv.name}
            icon={<Cpu size={16} />}
            actions={
              <>
                <StatusBadge status={inv.status} />
                <Switch on={inv.enabled} label={`${inv.name} enabled`} onChange={(v) => update(patchAsset('inverters', inv.id, { enabled: v }))} />
              </>
            }
          >
            <div className="stack">
              <div className="row between">
                <span className="stat-value" style={{ fontSize: 24 }}>
                  {fmt(inv.acOutKW, 1)}
                  <span className="unit">kW AC</span>
                </span>
                <span className="mono secondary small">{fmt(inv.loadingPct)} % load</span>
              </div>
              <Meter value={inv.loadingPct / 100} color={PV} label="Inverter loading" />
              <dl className="kv">
                <dt>DC input</dt>
                <dd>{fmt(inv.dcInKW, 1)} kW</dd>
                <dt>Efficiency</dt>
                <dd>{inv.efficiency ? (inv.efficiency * 100).toFixed(2) + ' %' : '—'}</dd>
                <dt>Clipping loss</dt>
                <dd style={{ color: inv.clippingKW > 0.5 ? 'var(--st-warn)' : undefined }}>{fmt(inv.clippingKW, 1)} kW</dd>
                <dt>Curtailed by EMS</dt>
                <dd style={{ color: inv.curtailedKW > 0.5 ? 'var(--st-warn)' : undefined }}>{fmt(inv.curtailedKW, 1)} kW</dd>
                <dt>Heat-sink temp</dt>
                <dd>{inv.temperature.toFixed(1)} °C</dd>
                <dt>Mode</dt>
                <dd>{s.bus.mode === 'blackout' ? 'Anti-islanding trip' : 'Grid-following MPPT'}</dd>
              </dl>
            </div>
          </Card>
        ))}
      </div>

      <div className="grid cols-2">
        <Card title="Inverter efficiency curve" icon={<Gauge size={16} />} subtitle="Euro-efficiency style characteristic with each inverter's live operating point">
          <XYChart
            data={effCurve}
            color={PV}
            xLabel="Loading"
            xUnit="%"
            yLabel="Efficiency %"
            yUnit="%"
            yDigits={1}
            yDomain={[90, 100]}
            points={s.inverters
              .filter((i) => i.acOutKW > 0.5)
              .map((i) => ({ x: Math.min(110, i.loadingPct), y: i.efficiency * 100, label: i.id.toUpperCase(), color: 'var(--text-primary)' }))}
          />
        </Card>
        <Card title="Losses breakdown" icon={<Scissors size={16} />} subtitle="Where the available solar energy goes right now">
          <dl className="kv" style={{ fontSize: 14, gap: '12px 16px' }}>
            <dt>Theoretical (STC × irradiance)</dt>
            <dd>{fmt((kWp * s.weather.irradiance * 1.06) / 1000, 1)} kW</dd>
            <dt>Temperature derate</dt>
            <dd>{fmt(Math.max(0, (avgCell - 25) * 0.35), 1)} %</dd>
            <dt>Soiling + DC wiring</dt>
            <dd>5.0 %</dd>
            <dt>DC at inverter input</dt>
            <dd>{fmt(dc, 1)} kW</dd>
            <dt>Inverter conversion loss</dt>
            <dd>{fmt(Math.max(0, dc - ac - curtailed - clipping), 1)} kW</dd>
            <dt>Clipping (AC rating)</dt>
            <dd>{fmt(clipping, 1)} kW</dd>
            <dt>EMS curtailment</dt>
            <dd>{fmt(curtailed, 1)} kW</dd>
            <dt style={{ color: 'var(--text-primary)', fontWeight: 600 }}>Delivered to bus</dt>
            <dd style={{ color: PV, fontWeight: 600 }}>{fmt(ac, 1)} kW</dd>
          </dl>
        </Card>
      </div>
    </main>
  );
}
