import type { CSSProperties, ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import type { SimState } from '@/sim/types';
import { IsoPlant } from './IsoPlant';
import './iso.css';

type Tone = 'on' | 'idle' | 'warn' | 'crit';

const pw = (kw: number) => {
  const a = Math.abs(kw);
  return a >= 1000 ? `${(kw / 1000).toFixed(2)} MW` : `${kw.toFixed(a < 10 ? 1 : 0)} kW`;
};
const en = (kwh: number) => (Math.abs(kwh) >= 1000 ? `${(kwh / 1000).toFixed(2)} MWh` : `${kwh.toFixed(0)} kWh`);
const pct = (x: number) => `${Math.round(x * 100)}%`;

function GlassCard({
  title,
  pill,
  tone,
  style,
  to,
  className,
  children,
}: {
  title: string;
  pill: string;
  tone: Tone;
  style?: CSSProperties;
  to: string;
  className?: string;
  children: ReactNode;
}) {
  const nav = useNavigate();
  return (
    <div
      className={`iso-card ${className ?? ''}`}
      style={style}
      role="link"
      tabIndex={0}
      onClick={() => nav(to)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') nav(to);
      }}
    >
      <div className="iso-card-head">
        <span className={`dot ${tone === 'on' ? '' : tone}`} />
        <strong>{title}</strong>
        <span className={`iso-pill ${tone === 'on' ? '' : tone}`}>{pill}</span>
      </div>
      {children}
    </div>
  );
}

function Rows({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="iso-rows">
      {items.map(([k, v]) => (
        <div key={k} style={{ display: 'contents' }}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function Ring({ value, size = 84 }: { value: number; size?: number }) {
  const r = size / 2 - 7;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-label={`Self-sufficiency ${pct(v)}`}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={7} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="#2dd4bf"
        strokeWidth={7}
        strokeLinecap="round"
        strokeDasharray={`${c * v} ${c}`}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
        style={{
          transition: 'stroke-dasharray 0.6s ease',
          filter: 'drop-shadow(0 0 4px rgba(45,212,191,0.6))',
        }}
      />
      <text x="50%" y="47%" textAnchor="middle" fill="#e6edf7" fontSize="19" fontWeight="600" fontFamily="var(--font-mono)">
        {Math.round(v * 100)}%
      </text>
      <text x="50%" y="64%" textAnchor="middle" fill="#8ea0b8" fontSize="7" letterSpacing="0.08em">
        SELF-SUPPLY
      </text>
    </svg>
  );
}

const STRATEGY_LABEL: Record<SimState['controls']['strategy'], string> = {
  'self-consumption': 'Self-consumption',
  'cost-optimal': 'Cost-optimal',
  resilience: 'Resilience',
};

export function IsoPlantView({ s }: { s: SimState }) {
  const f = s.flows;
  const t = s.today;
  const b = s.batteries[0];
  const energised = s.bus.mode !== 'blackout';

  // solar
  const invOn = s.inverters.filter((i) => i.enabled && i.acOutKW > 0.5);
  const invEff = invOn.length ? invOn.reduce((a, i) => a + i.efficiency, 0) / invOn.length : 0;
  const pvRated = s.inverters.reduce((a, i) => a + i.ratedKW, 0);

  // wind
  const turbOn = s.turbines.filter((x) => x.powerKW > 0.5).length;
  const windRated = s.turbines.reduce((a, x) => a + x.ratedKW, 0);
  const wtStopped = s.turbines.some((x) => x.status === 'stopped');

  // battery
  const usable = Math.max(0, (b.soc - b.socMin) * b.capacityKWh * b.soh);
  const bTone: Tone = b.soc < b.socMin + 0.05 ? 'warn' : Math.abs(b.powerKW) > 1 ? 'on' : 'idle';

  // diesel
  const dgRun = s.diesels.filter((d) => d.state === 'running');
  const dgStarting = s.diesels.some((d) => d.state === 'starting');
  const dgFault = s.diesels.some((d) => d.state === 'fault');
  const fuel =
    s.diesels.reduce((a, d) => a + d.fuelL, 0) /
    Math.max(
      1,
      s.diesels.reduce((a, d) => a + d.tankL, 0),
    );
  const fuelRate = s.diesels.reduce((a, d) => a + d.fuelRateLph, 0);

  // grid
  const g = s.grid.powerKW;
  const gTone: Tone = !s.grid.available ? 'crit' : !s.grid.breakerClosed ? 'warn' : Math.abs(g) > 0.5 ? 'on' : 'idle';
  const gPill = !s.grid.available
    ? 'Outage'
    : !s.grid.breakerClosed
      ? 'Open'
      : g > 0.5
        ? 'Importing'
        : g < -0.5
          ? 'Exporting'
          : 'Standby';

  // loads
  const feedersOn = s.feeders.filter((x) => !x.shed).length;
  const crit = s.feeders.filter((x) => x.loadClass === 'critical');
  const critServed = crit.length ? crit.every((x) => !x.shed && x.servedKW >= x.demandKW * 0.98) : true;

  // controller
  const selfSuff = t.load > 0.01 ? Math.max(0, 1 - t.gridImport / t.load) : 1;
  const renewNow = f.pv + f.wind;
  const surplus = renewNow - f.load;
  const autonomyH = f.load > 1 ? usable / f.load : Infinity;
  const modeText = s.bus.mode === 'grid-connected' ? 'Grid-tied' : s.bus.mode === 'islanded' ? 'Islanded' : 'Blackout';
  const formText = s.bus.formingSource === 'none' ? 'no forming source' : `${s.bus.formingSource} forming`;
  const ctrlTone: Tone = s.bus.mode === 'blackout' ? 'crit' : s.bus.mode === 'islanded' ? 'warn' : 'on';

  return (
    <section className="iso-wrap" aria-label="Plant overview">
      <div className="iso-scroll">
        <div className="iso-inner">
          <div className="iso-col">
            <GlassCard
              title="Wind turbines"
              pill={wtStopped ? 'Parked' : f.wind > 0.5 ? 'Generating' : 'Low wind'}
              tone={wtStopped ? 'warn' : f.wind > 0.5 ? 'on' : 'idle'}
              to="/wind"
            >
              <div className="iso-big">{pw(f.wind)}</div>
              <div className="iso-bar">
                <span
                  style={{
                    width: pct(windRated ? Math.min(1, f.wind / windRated) : 0),
                  }}
                />
              </div>
              <Rows
                items={[
                  ['Wind speed', `${s.weather.windSpeed.toFixed(1)} m/s`],
                  ['Turbines producing', `${turbOn} / ${s.turbines.length}`],
                  ['Today', en(t.wind)],
                ]}
              />
            </GlassCard>
            <GlassCard
              title="Solar farm"
              pill={f.pv > 0.5 ? 'Generating' : 'Night / idle'}
              tone={f.pv > 0.5 ? 'on' : 'idle'}
              to="/solar"
            >
              <div className="iso-big">{pw(f.pv)}</div>
              <div className="iso-bar">
                <span
                  style={{
                    width: pct(pvRated ? Math.min(1, f.pv / pvRated) : 0),
                  }}
                />
              </div>
              <Rows
                items={[
                  ['Irradiance', `${Math.round(s.weather.irradiance)} W/m²`],
                  ['Inverters online', `${invOn.length} / ${s.inverters.length}`],
                  ['Avg. efficiency', invOn.length ? `${(invEff * 100).toFixed(1)}%` : '–'],
                  ['Today', en(t.pv)],
                ]}
              />
            </GlassCard>
            <GlassCard
              title="Diesel gensets"
              pill={dgFault ? 'Fault' : dgRun.length ? `${dgRun.length} running` : dgStarting ? 'Starting' : 'Standby'}
              tone={dgFault ? 'crit' : dgRun.length || dgStarting ? 'warn' : 'idle'}
              to="/diesel"
            >
              <div className="iso-big">{pw(f.diesel)}</div>
              <div className="iso-bar">
                <span style={{ width: pct(fuel) }} />
              </div>
              <Rows
                items={[
                  ['Fuel in tanks', pct(fuel)],
                  ['Burn rate', `${fuelRate.toFixed(1)} L/h`],
                  ['Fuel used today', `${t.fuelL.toFixed(0)} L`],
                ]}
              />
            </GlassCard>
            <GlassCard
              title="Battery storage"
              pill={b.mode === 'charging' ? 'Charging' : b.mode === 'discharging' ? 'Discharging' : 'Idle'}
              tone={bTone}
              to="/storage"
            >
              <div className="iso-big">{pct(b.soc)}</div>
              <div className="iso-bar">
                <span style={{ width: pct(b.soc) }} />
              </div>
              <Rows
                items={[
                  [b.powerKW < -0.5 ? 'Charging at' : 'Discharging at', pw(Math.abs(b.powerKW))],
                  ['Usable energy', en(usable)],
                  ['Health', `${(b.soh * 100).toFixed(1)}%`],
                ]}
              />
            </GlassCard>
          </div>
          <IsoPlant s={s} />
          <div className="iso-col">
            <GlassCard
              title="EMS controller"
              pill={STRATEGY_LABEL[s.controls.strategy]}
              tone={ctrlTone}
              to="/config"
              className="iso-ctrl"
            >
              <div className="eyebrow">OPERATING MODE</div>
              <div className="iso-ctrl-mode">
                {modeText} · <span style={{ color: '#5eead4' }}>{formText}</span>
              </div>
              <div className="iso-ring-row">
                <Ring value={selfSuff} />
                <Rows
                  items={[
                    ['Frequency', `${s.bus.frequency.toFixed(2)} Hz`],
                    ['Renewables', pw(renewNow)],
                    [surplus >= 0 ? 'Surplus' : 'Deficit', pw(Math.abs(surplus))],
                    ['Autonomy', Number.isFinite(autonomyH) ? `${autonomyH.toFixed(1)} h` : '–'],
                  ]}
                />
              </div>
            </GlassCard>
            <GlassCard title="Grid substation" pill={gPill} tone={gTone} to="/grid">
              <div className="iso-big">{pw(g)}</div>
              <Rows
                items={[
                  ['Breaker', s.grid.breakerClosed ? 'Closed' : 'Open'],
                  ['Tariff', `$${s.grid.tariff.toFixed(2)}/kWh`],
                  ['Imported today', en(t.gridImport)],
                  ['Exported today', en(t.gridExport)],
                ]}
              />
            </GlassCard>
            <GlassCard
              title="Load district"
              pill={!energised ? 'Dark' : feedersOn < s.feeders.length ? 'Shedding' : 'Supplied'}
              tone={!energised ? 'crit' : feedersOn < s.feeders.length ? 'warn' : 'on'}
              to="/loads"
            >
              <div className="iso-big">{pw(f.load)}</div>
              <Rows
                items={[
                  ['Feeders online', `${feedersOn} / ${s.feeders.length}`],
                  ['Critical loads', critServed ? 'Served' : 'At risk'],
                  ['Unserved', pw(f.unserved)],
                  ['Consumed today', en(t.load)],
                ]}
              />
            </GlassCard>
          </div>
        </div>
      </div>
    </section>
  );
}
