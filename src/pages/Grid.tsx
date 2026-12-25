import { Activity, ArrowDownUp, Cable, Factory, Gauge, PlugZap, Receipt, Thermometer, Waves } from 'lucide-react';
import { SyncHow } from '@/components/how/HowItWorks';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/layout/PageHeader';
import { Stat } from '@/components/ui/Stat';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Meter, ToggleRow } from '@/components/ui/Controls';
import { Legend, TimeChart } from '@/components/charts/TimeChart';
import { tariffAt, tariffBand, SITE } from '@/sim/config';
import { CAP_BANK, lineCurrent } from '@/sim/models/reactive';
import { formatDuration, hourOfDay } from '@/sim/time';
import { setControl, setOverride } from '@/state/actions';
import { useSim } from '@/state/SimulationContext';
import { SOURCE_COLORS } from '@/utils/colors';
import { fmt } from '@/utils/format';

const G = SOURCE_COLORS.grid;

export default function Grid() {
  const { state: s, history, fast, update } = useSim();
  const g = s.grid;
  const hour = hourOfDay(s.t);
  const fastData = fast.map((p) => ({ t: p.tick, frequency: p.frequency, voltage: p.voltage * 415 }));
  const q = s.reactive;
  const loadAmps = lineCurrent(s.flows.load, q.source, SITE.nominalVoltageKV * Math.max(0.01, s.bus.voltagePu));
  const tariffs = Array.from({ length: 24 }, (_, h) => ({ h, v: tariffAt(h) }));

  return (
    <main className="page">
      <PageHeader />
      <div className="grid cols-5">
        <Stat
          label="Grid exchange"
          icon={<ArrowDownUp size={14} />}
          color={G}
          value={g.breakerClosed ? fmt(Math.abs(g.powerKW)) : '—'}
          unit={g.breakerClosed ? 'kW' : undefined}
          foot={!g.breakerClosed ? 'Breaker open' : g.powerKW >= 0 ? `Import · limit ${g.importLimitKW} kW` : `Export · limit ${g.exportLimitKW} kW`}
        />
        <Stat label="Frequency" icon={<Waves size={14} />} color="var(--st-good)" value={s.bus.frequency.toFixed(3)} unit="Hz" foot={`Nominal ${SITE.nominalFrequency} Hz · ±0.5 Hz band`} />
        <Stat label="Consumer voltage" icon={<Gauge size={14} />} color="var(--st-good)" value={fmt(s.bus.voltagePu * 415)} unit="V" foot={`${s.bus.voltagePu.toFixed(3)} pu · 11 kV ring at ${(s.bus.voltagePu * SITE.mediumKV).toFixed(2)} kV`} />
        <Stat label="Tariff now" icon={<Receipt size={14} />} color="var(--accent)" value={`$${g.tariff.toFixed(2)}`} unit="/kWh" foot={`${tariffBand(hour)} · feed-in $${SITE.feedInTariff.toFixed(2)}`} />
        <Stat label="Imported today" icon={<PlugZap size={14} />} color={G} value={fmt(s.today.gridImport)} unit="kWh" foot={`Exported ${fmt(s.today.gridExport)} kWh`} />
      </div>

      <div className="grid cols-3">
        <Card
          title="Utility point of common coupling"
          icon={<PlugZap size={16} />}
          actions={
            !g.available ? (
              <Badge tone="crit" live>
                Outage
              </Badge>
            ) : g.breakerClosed ? (
              <Badge tone="good">CB-01 closed</Badge>
            ) : (
              <Badge tone="warn" live>
                Resync {formatDuration(Math.max(0, 300 - g.resyncTimerS))}
              </Badge>
            )
          }
        >
          <div className="stack">
            <dl className="kv">
              <dt>Feeder</dt>
              <dd>{g.name}</dd>
              <dt>Import / export limit</dt>
              <dd>
                {g.importLimitKW} / {g.exportLimitKW} kW
              </dd>
              <dt>Operating mode</dt>
              <dd>{s.bus.mode}</dd>
              <dt>V/f reference</dt>
              <dd>{s.bus.formingSource}</dd>
              <dt>Protection</dt>
              <dd>27/59, 81O/U, ROCOF</dd>
              <dt>Re-sync window</dt>
              <dd>5 min stable · Δf &lt; 0.1 Hz</dd>
            </dl>
            <ToggleRow
              label="Run as an island"
              hint="Planned islanding: opens CB-01 although the utility is healthy"
              on={s.controls.islandCommand}
              onChange={(v) => update(setControl('islandCommand', v))}
            />
            <div className="row wrap">
              {g.available ? (
                <button className="btn danger" onClick={() => update(setOverride('gridOutage', true))}>
                  <Activity size={15} /> Simulate utility outage
                </button>
              ) : (
                <button className="btn success" onClick={() => update(setOverride('gridOutage', false))}>
                  <PlugZap size={15} /> Restore utility supply
                </button>
              )}
            </div>
            <ToggleRow label="Allow export to grid" hint="Otherwise surplus is curtailed once the BESS is full" on={s.controls.exportAllowed} onChange={(v) => update(setControl('exportAllowed', v))} />
          </div>
        </Card>
        <Card className="span-2" title="Power quality · live" icon={<Waves size={16} />} subtitle="Per-tick bus frequency: watch the transient when the breaker opens and the BESS takes over">
          <TimeChart
            data={fastData}
            unit="Hz"
            digits={2}
            yTickDigits={1}
            height={250}
            yDomain={[48.4, 50.6]}
            xFormatter={(t) => `#${t}`}
            refLines={[
              { y: 50.5, color: 'var(--st-crit)' },
              { y: 50 },
              { y: 49.5, color: 'var(--st-crit)', label: 'UF trip band' },
            ]}
            series={[{ key: 'frequency', label: 'Frequency', color: 'var(--st-good)', width: 1.8 }]}
          />
        </Card>
      </div>

      <SyncHow s={s} />

      <div className="grid cols-3">
        <Card className="span-2" title="Grid exchange" icon={<ArrowDownUp size={16} />} subtitle="Positive imports from the utility, negative exports surplus">
          <div className="stack">
            <Legend items={[{ label: 'Grid power', color: G }]} />
            <TimeChart
              data={history}
              unit="kW"
              height={230}
              refLines={[{ y: 0 }, { y: g.importLimitKW, label: 'import limit' }, { y: -g.exportLimitKW, label: 'export limit' }]}
              series={[{ key: 'grid', label: 'Grid', color: G, type: 'area', fillOpacity: 0.25 }]}
            />
          </div>
        </Card>
        <Card title="Time-of-use tariff" icon={<Receipt size={16} />} subtitle="Utility energy price by hour">
          <div className="stack" style={{ gap: 4 }}>
            {tariffs.map(({ h, v }) => (
              <div key={h} className="row" style={{ gap: 8, opacity: Math.floor(hour) === h ? 1 : 0.75 }}>
                <span className="mono xs muted" style={{ width: 36 }}>
                  {String(h).padStart(2, '0')}:00
                </span>
                <div style={{ flex: 1 }}>
                  <Meter value={v / 0.3} color={Math.floor(hour) === h ? 'var(--accent)' : 'var(--border-strong)'} label={`tariff ${h}h`} />
                </div>
                <span className="mono xs" style={{ width: 42, textAlign: 'right' }}>
                  ${v.toFixed(2)}
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card title="Reactive power and power factor" icon={<Waves size={16} />} subtitle="Motors and transformers need reactive power (kvar) for their magnetic field. It does no work, but it loads the cables.">
        <div className="grid cols-4">
          <div className="stack">
            <ToggleRow
              label="Capacitor bank on automatic"
              hint={`${CAP_BANK.steps} steps of ${CAP_BANK.stepKvar} kvar at the 415 V load board`}
              on={s.controls.pfCorrection}
              onChange={(v) => update(setControl('pfCorrection', v))}
            />
          </div>
          <div>
            <div className="xs muted">Loads draw</div>
            <div className="stat-value" style={{ fontSize: 22 }}>
              {fmt(q.load)}
              <span className="unit">kvar</span>
            </div>
            <div className="xs muted">Capacitors supply {fmt(q.capacitor)} kvar</div>
          </div>
          <div>
            <div className="xs muted">Power factor upstream</div>
            <div className="stat-value" style={{ fontSize: 22, color: q.powerFactor < 0.95 ? 'var(--st-warn)' : undefined }}>
              {q.powerFactor.toFixed(3)}
            </div>
            <div className="xs muted">Active {fmt(s.flows.load)} kW · reactive {fmt(q.source)} kvar</div>
          </div>
          <div>
            <div className="xs muted">Current through TX-03 (415 V)</div>
            <div className="stat-value" style={{ fontSize: 22 }}>
              {fmt(loadAmps)}
              <span className="unit">A</span>
            </div>
            <div className="xs muted">I = S / (√3 · V)</div>
          </div>
        </div>
      </Card>

      <Card title="Transformers" icon={<Factory size={16} />} subtitle="Loading, losses and top-oil temperature (thermal time constant ≈ 2.5 h)" flush>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Transformer</th>
                <th className="num">Rating</th>
                <th className="num">Voltage</th>
                <th className="num">Power</th>
                <th className="num">Current (HV side)</th>
                <th style={{ width: 180 }}>Loading</th>
                <th className="num">Losses</th>
                <th className="num">Top-oil</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {s.transformers.map((tx) => (
                <tr key={tx.id}>
                  <td>
                    <span className="row">
                      <Cable size={14} className="muted" />
                      {tx.name}
                    </span>
                  </td>
                  <td className="num mono">{fmt(tx.ratedKVA)} kVA</td>
                  <td className="num mono">
                    {tx.primaryKV} / {tx.secondaryKV} kV
                  </td>
                  <td className="num mono">{fmt(Math.abs(tx.powerKW))} kW</td>
                  <td className="num mono">{fmt(lineCurrent(tx.powerKW, tx.kvar, Math.max(tx.primaryKV, tx.secondaryKV)), 1)} A</td>
                  <td>
                    <div className="row">
                      <div style={{ flex: 1 }}>
                        <Meter value={tx.loadingPct / 100} color={tx.loadingPct > 90 ? 'var(--st-crit)' : tx.loadingPct > 70 ? 'var(--st-warn)' : G} label="loading" />
                      </div>
                      <span className="mono xs" style={{ width: 38, textAlign: 'right' }}>
                        {fmt(tx.loadingPct)}%
                      </span>
                    </div>
                  </td>
                  <td className="num mono">{fmt(tx.lossesKW, 2)} kW</td>
                  <td className="num mono">
                    <span className="row" style={{ justifyContent: 'flex-end' }}>
                      <Thermometer size={13} className="muted" />
                      {tx.oilTemp.toFixed(1)} °C
                    </span>
                  </td>
                  <td>
                    <StatusBadge status={tx.status} label={tx.status === 'offline' ? 'De-energised' : tx.status === 'fault' ? 'Overload' : undefined} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </main>
  );
}
