import {
  BatteryCharging,
  CheckCircle2,
  Circle,
  CloudLightning,
  CloudSun,
  Clock,
  FlaskConical,
  Fuel,
  Hand,
  Pencil,
  Play,
  Plus,
  PlugZap,
  Power,
  Square,
  SlidersHorizontal,
  Timer,
  Trash2,
  Wrench,
  Workflow,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Slider, Switch, ToggleRow } from '@/components/ui/Controls';
import { NetworkView } from '@/components/network/NetworkView';
import { PowerBalanceChart } from '@/components/panels/PowerBalanceChart';
import { EventFeed } from '@/components/panels/EventFeed';
import { FaultPanel } from '@/components/simulation/FaultPanel';
import { ScenarioBuilder, newScenario } from '@/components/simulation/ScenarioBuilder';
import { SCENARIOS, getScenario, type Scenario, type ScenarioIcon } from '@/sim/scenarios';
import { formatClock, formatDuration } from '@/sim/time';
import { setControl, setOverride } from '@/state/actions';
import { compileScenario, deleteOwnScenario, useOwnScenarios, type OwnScenario } from '@/state/ownScenarios';
import { useSim } from '@/state/SimulationContext';
import { SOURCE_COLORS } from '@/utils/colors';
import './scenarios.css';

const ICONS: Record<ScenarioIcon, { icon: LucideIcon; color: string }> = {
  own: { icon: Wrench, color: 'var(--accent)' },
  clouds: { icon: CloudSun, color: SOURCE_COLORS.pv },
  battery: { icon: BatteryCharging, color: SOURCE_COLORS.battery },
  outage: { icon: PlugZap, color: SOURCE_COLORS.grid },
  diesel: { icon: Fuel, color: SOURCE_COLORS.diesel },
  storm: { icon: CloudLightning, color: SOURCE_COLORS.wind },
  blackstart: { icon: Power, color: 'var(--st-crit)' },
};

const speedText = (v: number) => (v === 60 ? '1 min/s' : v === 300 ? '5 min/s' : '15 min/s');

type Mode = 'auto' | 'guided';
const MODES: { id: Mode; name: string; text: string; icon: LucideIcon }[] = [
  { id: 'auto', name: 'Automatic', text: 'The stages follow each other by the clock.', icon: Timer },
  { id: 'guided', name: 'Guided', text: 'Each stage waits until you press “Next stage”, so there is time to look and discuss.', icon: Hand },
];
const MODE_KEY = 'gridtwin.scenario-mode';
const readMode = (): Mode => {
  try {
    return localStorage.getItem(MODE_KEY) === 'guided' ? 'guided' : 'auto';
  } catch {
    return 'auto';
  }
};
const saveMode = (m: Mode) => {
  try {
    localStorage.setItem(MODE_KEY, m);
  } catch {
    /* storage unavailable: the choice lasts until the page is closed */
  }
};

function ScenarioCard({ sc, mode, extra }: { sc: Scenario; mode: Mode; extra?: ReactNode }) {
  const { state: s, runScenario, stopScenario } = useSim();
  const meta = ICONS[sc.icon];
  const isActive = s.scenario?.id === sc.id;
  return (
    <article className={`card scenario ${isActive ? 'active' : ''}`} style={{ ['--sc' as string]: meta.color }}>
      <div className="sc-head">
        <div className="sc-icon">
          <meta.icon size={20} />
        </div>
        <div>
          <h3>{sc.title}</h3>
          <div className="xs muted row" style={{ gap: 10 }}>
            <span className="row" style={{ gap: 4 }}>
              <Clock size={12} /> {String(sc.startHour).padStart(2, '0')}:00 · {formatDuration(sc.durationS)}
            </span>
            <span className="row" style={{ gap: 4 }}>
              <Zap size={12} /> {speedText(sc.speed)}
            </span>
          </div>
        </div>
      </div>
      <p className="sc-summary">{sc.summary}</p>
      <ul className="sc-learn">
        {sc.learn.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
      <div className="sc-foot">
        {isActive ? (
          <button className="btn danger" onClick={stopScenario}>
            <Square size={14} /> Stop scenario
          </button>
        ) : (
          <button className="btn primary" onClick={() => runScenario(sc.id, mode === 'guided')}>
            <Play size={14} /> {mode === 'guided' ? 'Start guided' : 'Run scenario'}
          </button>
        )}
        {extra}
      </div>
    </article>
  );
}

export default function Scenarios() {
  const { state: s, history, update, stopScenario, setGuided, jumpToHour } = useSim();
  const own = useOwnScenarios();
  const [saved, setSaved] = useState<Mode>(readMode);
  const [draft, setDraft] = useState<OwnScenario | null>(null);
  const [removing, setRemoving] = useState('');
  // a running scenario shows the mode it is in
  const mode: Mode = s.scenario ? (s.scenario.guided ? 'guided' : 'auto') : saved;
  const choose = (m: Mode) => {
    setSaved(m);
    saveMode(m);
    if (s.scenario) setGuided(m === 'guided');
  };
  const active = s.scenario ? getScenario(s.scenario.id) : undefined;
  const elapsed = s.scenario ? s.t - s.scenario.startT : 0;
  const scenarioEvents = s.events.filter((e) => e.source === 'Scenario' || e.severity !== 'info').slice(0, 30);
  const recent = active ? history.filter((h) => h.t >= s.scenario!.startT - 3600) : history.slice(-96);

  return (
    <main className="page">
      <PageHeader description="Run scripted events against the live twin, or drive the weather, demand and grid by hand. Each scenario simulates forward from the current state of the network to its start time." />

      {active && (
        <Card
          title={active.title}
          icon={<FlaskConical size={16} />}
          subtitle={s.scenario!.guided ? `Guided · stage ${s.scenario!.nextStep} of ${active.steps.length}` : `Started ${formatClock(s.scenario!.startT)} · ${formatDuration(Math.min(elapsed, active.durationS))} of ${formatDuration(active.durationS)}`}
          actions={
            <>
              <Badge tone="info" live>
                Running
              </Badge>
              <button className="btn sm danger" onClick={stopScenario}>
                <Square size={13} /> Stop
              </button>
            </>
          }
        >
          <div className="progress">
            <span style={{ width: `${s.scenario!.guided ? (s.scenario!.nextStep / active.steps.length) * 100 : Math.min(100, (elapsed / active.durationS) * 100)}%` }} />
          </div>
          <ol className="timeline">
            {active.steps.map((st, i) => {
              const done = i < s.scenario!.nextStep;
              const current = i === s.scenario!.nextStep - 1;
              return (
                <li key={i} className={`${done ? 'done' : ''} ${current ? 'current' : ''}`}>
                  {done ? <CheckCircle2 size={16} /> : <Circle size={16} />}
                  <div>
                    <div className="tl-title">
                      {!s.scenario!.guided && <span className="mono muted">+{formatDuration(st.at)}</span>} {st.title}
                    </div>
                    <div className="tl-text">{st.narration}</div>
                  </div>
                </li>
              );
            })}
          </ol>
        </Card>
      )}

      <Card title="Mode" icon={<Hand size={16} />}>
        <div className="sim-modes" role="radiogroup" aria-label="Mode">
          {MODES.map((m) => (
            <button key={m.id} role="radio" aria-checked={mode === m.id} className={mode === m.id ? 'on' : ''} onClick={() => choose(m.id)}>
              <m.icon size={20} />
              <span>
                <strong>{m.name}</strong>
                {m.text}
              </span>
            </button>
          ))}
        </div>
      </Card>

      <div className="grid cols-3">
        {SCENARIOS.map((sc) => (
          <ScenarioCard key={sc.id} sc={sc} mode={mode} />
        ))}
      </div>

      <section className="sim-own">
        <div className="row between wrap">
          <h2>My scenarios</h2>
          <button className="btn" onClick={() => setDraft(newScenario())}>
            <Plus size={14} /> Build a scenario
          </button>
        </div>
        {draft && <ScenarioBuilder key={draft.id} start={draft} onClose={() => setDraft(null)} />}
        {own.length > 0 ? (
          <div className="grid cols-3">
            {own.map((o) => {
              const running = s.scenario?.id === o.id;
              return (
                <ScenarioCard
                  key={o.id}
                  sc={compileScenario(o)}
                  mode={mode}
                  extra={
                    !running &&
                    (removing === o.id ? (
                      <>
                        <button className="btn danger" onClick={() => (deleteOwnScenario(o.id), setRemoving(''))}>
                          Delete it
                        </button>
                        <button className="btn ghost" onClick={() => setRemoving('')}>
                          Keep it
                        </button>
                      </>
                    ) : (
                      <>
                        <button className="btn" onClick={() => setDraft(o)}>
                          <Pencil size={14} /> Change
                        </button>
                        <button className="btn ghost" aria-label={`Delete ${o.title}`} onClick={() => setRemoving(o.id)}>
                          <Trash2 size={14} />
                        </button>
                      </>
                    ))
                  }
                />
              );
            })}
          </div>
        ) : (
          !draft && <p className="small secondary">Nothing here yet. Build a scenario from any mix of equipment faults, outages, weather and demand, with your own explanations.</p>
        )}
      </section>

      <FaultPanel />

      <Card title="Live network" icon={<Workflow size={16} />} subtitle="Watch the sources switch as the scenario unfolds">
        <NetworkView />
      </Card>

      <div className="grid cols-3">
        <Card className="span-2" title="Power balance" icon={<Zap size={16} />} subtitle={active ? 'From one hour before the scenario started' : 'Last 8 hours'}>
          <PowerBalanceChart history={recent} height={260} />
        </Card>
        <Card title="What-if controls" icon={<SlidersHorizontal size={16} />} subtitle={active ? 'The running scenario may override these' : 'Manual overrides on top of the physical models'}>
          <div className="stack" style={{ gap: 16 }}>
            <div className="stack" style={{ gap: 8 }}>
              <div className="row between small">
                <span>Cloud cover</span>
                <span className="row xs muted">
                  auto
                  <Switch on={s.overrides.cloudCover === null} label="Automatic cloud cover" onChange={(v) => update(setOverride('cloudCover', v ? null : s.weather.cloudCover))} />
                </span>
              </div>
              <Slider
                label="Sky condition"
                value={Math.round((s.overrides.cloudCover ?? s.weather.cloudCover) * 100)}
                min={0}
                max={100}
                display={`${Math.round((s.overrides.cloudCover ?? s.weather.cloudCover) * 100)} % · ${Math.round(s.weather.irradiance)} W/m²`}
                color={SOURCE_COLORS.pv}
                disabled={s.overrides.cloudCover === null}
                onChange={(v) => update(setOverride('cloudCover', v / 100))}
              />
            </div>
            <div className="stack" style={{ gap: 8 }}>
              <div className="row between small">
                <span>Wind speed</span>
                <span className="row xs muted">
                  auto
                  <Switch on={s.overrides.windSpeed === null} label="Automatic wind" onChange={(v) => update(setOverride('windSpeed', v ? null : Math.round(s.weather.windSpeed)))} />
                </span>
              </div>
              <Slider
                label="Hub-height wind"
                value={Number((s.overrides.windSpeed ?? s.weather.windSpeed).toFixed(1))}
                min={0}
                max={30}
                step={0.5}
                display={`${(s.overrides.windSpeed ?? s.weather.windSpeed).toFixed(1)} m/s`}
                color={SOURCE_COLORS.wind}
                disabled={s.overrides.windSpeed === null}
                onChange={(v) => update(setOverride('windSpeed', v))}
              />
            </div>
            <Slider
              label="Demand"
              value={s.overrides.loadMultiplier}
              min={0.5}
              max={1.6}
              step={0.05}
              display={`×${s.overrides.loadMultiplier.toFixed(2)}`}
              onChange={(v) => update(setOverride('loadMultiplier', v))}
            />
            <div>
              <ToggleRow label="Utility grid available" hint="Turn off to trip the intertie" on={!s.overrides.gridOutage} onChange={(v) => update(setOverride('gridOutage', !v))} />
              <ToggleRow label="Diesel auto-start" on={s.controls.dieselAutoStart} onChange={(v) => update(setControl('dieselAutoStart', v))} />
              <ToggleRow label="Export to grid" on={s.controls.exportAllowed} onChange={(v) => update(setControl('exportAllowed', v))} />
            </div>
            <div className="stack" style={{ gap: 8 }}>
              <span className="small secondary">Simulate forward to</span>
              <div className="row wrap">
                {[
                  [6, 'Sunrise'],
                  [12, 'Noon'],
                  [18, 'Evening peak'],
                  [0, 'Midnight'],
                ].map(([h, l]) => (
                  <button key={h} className="btn sm" onClick={() => jumpToHour(h as number)}>
                    {l}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </Card>
      </div>

      <Card title="Narration & alarms" icon={<FlaskConical size={16} />} flush>
        <div style={{ maxHeight: 340, overflowY: 'auto' }}>
          <EventFeed events={scenarioEvents} limit={30} />
        </div>
      </Card>
    </main>
  );
}
