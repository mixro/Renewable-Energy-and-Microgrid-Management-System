import {
  BatteryCharging,
  CheckCircle2,
  Circle,
  CloudLightning,
  CloudSun,
  Clock,
  FlaskConical,
  Fuel,
  Play,
  PlugZap,
  Power,
  Square,
  SlidersHorizontal,
  Workflow,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Slider, Switch, ToggleRow } from '@/components/ui/Controls';
import { SingleLineDiagram } from '@/components/diagram/SingleLineDiagram';
import { PowerBalanceChart } from '@/components/panels/PowerBalanceChart';
import { EventFeed } from '@/components/panels/EventFeed';
import { SCENARIOS, getScenario, type ScenarioIcon } from '@/sim/scenarios';
import { formatClock, formatDuration } from '@/sim/time';
import { setControl, setOverride } from '@/state/actions';
import { useSim } from '@/state/SimulationContext';
import { SOURCE_COLORS } from '@/utils/colors';
import './scenarios.css';

const ICONS: Record<ScenarioIcon, { icon: LucideIcon; color: string }> = {
  clouds: { icon: CloudSun, color: SOURCE_COLORS.pv },
  battery: { icon: BatteryCharging, color: SOURCE_COLORS.battery },
  outage: { icon: PlugZap, color: SOURCE_COLORS.grid },
  diesel: { icon: Fuel, color: SOURCE_COLORS.diesel },
  storm: { icon: CloudLightning, color: SOURCE_COLORS.wind },
  blackstart: { icon: Power, color: '#f2545b' },
};

const speedText = (v: number) => (v === 60 ? '1 min/s' : v === 300 ? '5 min/s' : '15 min/s');

export default function Scenarios() {
  const { state: s, history, update, runScenario, stopScenario, jumpToHour } = useSim();
  const active = s.scenario ? getScenario(s.scenario.id) : undefined;
  const elapsed = s.scenario ? s.t - s.scenario.startT : 0;
  const scenarioEvents = s.events.filter((e) => e.source === 'Scenario' || e.severity !== 'info').slice(0, 30);
  const recent = active ? history.filter((h) => h.t >= s.scenario!.startT - 3600) : history.slice(-96);

  return (
    <main className="page">
      <div className="page-head">
        <div>
          <h2>Scenario lab</h2>
          <p>
            Run scripted events against the live twin, or drive the weather, demand and grid by hand. Every scenario starts from the
            current state of the network and simulates forward to its start time.
          </p>
        </div>
      </div>

      {active && (
        <Card
          title={active.title}
          icon={<FlaskConical size={16} />}
          subtitle={`Started ${formatClock(s.scenario!.startT)} · ${formatDuration(Math.min(elapsed, active.durationS))} of ${formatDuration(active.durationS)}`}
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
            <span style={{ width: `${Math.min(100, (elapsed / active.durationS) * 100)}%` }} />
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
                      <span className="mono muted">+{formatDuration(st.at)}</span> {st.title}
                    </div>
                    <div className="tl-text">{st.narration}</div>
                  </div>
                </li>
              );
            })}
          </ol>
        </Card>
      )}

      <div className="grid cols-3">
        {SCENARIOS.map((sc) => {
          const meta = ICONS[sc.icon];
          const isActive = s.scenario?.id === sc.id;
          return (
            <article key={sc.id} className={`card scenario ${isActive ? 'active' : ''}`} style={{ ['--sc' as string]: meta.color }}>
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
                  <button className="btn primary" onClick={() => runScenario(sc.id)}>
                    <Play size={14} /> Run scenario
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>

      <div className="grid cols-3">
        <Card className="span-2" title="Live network" icon={<Workflow size={16} />} subtitle="Watch the sources switch as the scenario unfolds">
          <SingleLineDiagram s={s} />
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

      <div className="grid cols-3">
        <Card className="span-2" title="Power balance" icon={<Zap size={16} />} subtitle={active ? 'From one hour before the scenario started' : 'Last 8 hours'}>
          <PowerBalanceChart history={recent} height={260} />
        </Card>
        <Card title="Narration & alarms" icon={<FlaskConical size={16} />} flush>
          <div style={{ maxHeight: 340, overflowY: 'auto' }}>
            <EventFeed events={scenarioEvents} limit={30} />
          </div>
        </Card>
      </div>
    </main>
  );
}
