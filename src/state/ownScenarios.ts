import { useSyncExternalStore } from 'react';
import { faultInfo } from '@/sim/faultInfo';
import { injectFault, repairFaults } from '@/sim/faults';
import { setOwnScenarios, type Scenario, type ScenarioStep } from '@/sim/scenarios';
import type { FaultType, Severity, SimState } from '@/sim/types';
import { patchAsset, setControl, setFeederBreaker, setOverride } from './actions';

type Change = (s: SimState) => SimState;

/** What can happen in a stage besides an equipment fault. */
export interface EventInfo {
  id: string;
  name: string;
  effect: string;
  severity?: Severity;
  /** Slider for events that need a value */
  value?: { label: string; min: number; max: number; step: number; start: number; unit: string };
  apply: (value: number) => Change;
}

const same: Change = (s) => s;

export const EVENTS: EventInfo[] = [
  { id: 'none', name: 'Nothing new, only observe', effect: 'The plant runs on, and you explain what to look at.', apply: () => same },
  { id: 'outage', name: 'Utility fails', effect: 'CB-01 opens and the site runs as an island.', severity: 'critical', apply: () => setOverride('gridOutage', true) },
  { id: 'restore', name: 'Utility returns', effect: 'The site reconnects after five stable minutes.', severity: 'success', apply: () => setOverride('gridOutage', false) },
  { id: 'repair', name: 'Repair all equipment faults', effect: 'Every faulty part works again.', severity: 'success', apply: () => (s) => repairFaults(s) },
  { id: 'cloud', name: 'Cloud cover changes', effect: 'The solar power follows the clouds.', value: { label: 'Cloud cover', min: 0, max: 100, step: 5, start: 90, unit: '%' }, apply: (v) => setOverride('cloudCover', v / 100) },
  { id: 'wind', name: 'Wind changes', effect: 'Above 25 m/s the turbines stop.', value: { label: 'Wind speed', min: 0, max: 30, step: 1, start: 27, unit: 'm/s' }, apply: (v) => setOverride('windSpeed', v) },
  { id: 'demand', name: 'Demand changes', effect: 'All consumers together need more or less power.', value: { label: 'Demand', min: 50, max: 160, step: 5, start: 140, unit: '%' }, apply: (v) => setOverride('loadMultiplier', v / 100) },
  { id: 'battery-level', name: 'Battery charge jumps', effect: 'Use it to reach a low or full battery without waiting.', value: { label: 'State of charge', min: 10, max: 95, step: 5, start: 20, unit: '%' }, apply: (v) => patchAsset('batteries', 'bess-1', { soc: v / 100 }) },
  { id: 'battery-off', name: 'Battery taken out for maintenance', effect: 'The battery is isolated by the operator.', severity: 'warning', apply: () => patchAsset('batteries', 'bess-1', { enabled: false }) },
  { id: 'battery-on', name: 'Battery back in service', effect: 'The battery joins the network again.', severity: 'success', apply: () => patchAsset('batteries', 'bess-1', { enabled: true }) },
  { id: 'export-off', name: 'Utility blocks export', effect: 'Surplus power has to be stored or held back.', severity: 'warning', apply: () => setControl('exportAllowed', false) },
  { id: 'export-on', name: 'Utility allows export again', effect: 'Surplus power can be sold.', apply: () => setControl('exportAllowed', true) },
  { id: 'feeders-close', name: 'Close all feeder breakers', effect: 'Use it after the repair of an earth fault. A feeder with a fault trips again.', severity: 'success', apply: () => (s) => s.feeders.reduce((x, f) => setFeederBreaker(f.id, 'closed')(x), s) },
];

const FAULT = 'fault:';
export const eventInfo = (id: string) => EVENTS.find((e) => e.id === id);
/** Id used in the list of events for an equipment fault */
export const faultEventId = (type: FaultType) => `${FAULT}${type}`;
export const faultOfEvent = (id: string) => (id.startsWith(FAULT) ? faultInfo(id.slice(FAULT.length)) : undefined);

export interface OwnStage {
  /** Id from EVENTS, or `fault:` with a fault type */
  event: string;
  /** Part for an equipment fault */
  part: string;
  value: number;
  title: string;
  text: string;
  /** Sim-minutes after the stage before it */
  wait: number;
}

export interface OwnScenario {
  id: string;
  title: string;
  startHour: number;
  /** State of charge at the start, % */
  soc: number;
  stages: OwnStage[];
}

/** Time the last stage gets before the scenario ends */
const TAIL_S = 30 * 60;

export function compileScenario(o: OwnScenario): Scenario {
  let at = 0;
  const faults: NonNullable<Scenario['faults']> = [];
  const steps: ScenarioStep[] = [
    { at: 0, title: 'Normal operation', narration: `The plant runs normally with the battery at ${o.soc} %. Note the readings before anything happens.` },
    ...o.stages.map((st): ScenarioStep => {
      at += st.wait * 60;
      const fault = faultOfEvent(st.event);
      const event = eventInfo(st.event);
      if (fault) faults.push({ type: fault.type, target: st.part });
      return {
        at,
        title: st.title.trim() || fault?.name || event?.name || 'Observe',
        narration: st.text.trim() || fault?.effect || event?.effect || '',
        severity: fault ? 'warning' : event?.severity,
        apply: fault ? (s) => injectFault(s, fault.type, st.part) : event?.apply(st.value),
      };
    }),
  ];
  const durationS = at + TAIL_S;
  return {
    id: o.id,
    title: o.title,
    summary: `Your own scenario with ${o.stages.length === 1 ? 'one stage' : `${o.stages.length} stages`} after a normal start.`,
    icon: 'own',
    startHour: o.startHour,
    durationS,
    speed: durationS <= 2 * 3600 ? 60 : durationS <= 6 * 3600 ? 300 : 900,
    learn: steps.slice(1).map((x) => x.title),
    setup: patchAsset('batteries', 'bess-1', { soc: o.soc / 100 }),
    steps,
    faults,
  };
}

const KEY = 'gridtwin.scenarios.v1';
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const num = (v: unknown, min: number, max: number, other: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : other);
const str = (v: unknown) => (typeof v === 'string' ? v : '');

function parse(raw: string | null): OwnScenario[] {
  const list: unknown = JSON.parse(raw ?? '[]');
  if (!Array.isArray(list)) return [];
  return list.filter(isObject).flatMap((o) => {
    const stages = (Array.isArray(o.stages) ? o.stages : [])
      .filter(isObject)
      .filter((x) => eventInfo(str(x.event)) || faultOfEvent(str(x.event)))
      .map((x) => ({ event: str(x.event), part: str(x.part), value: num(x.value, 0, 1000, 0), title: str(x.title), text: str(x.text), wait: num(x.wait, 1, 720, 15) }));
    return str(o.id) && stages.length ? [{ id: str(o.id), title: str(o.title) || 'My scenario', startHour: num(o.startHour, 0, 23, 12), soc: num(o.soc, 10, 95, 60), stages }] : [];
  });
}

function read(): OwnScenario[] {
  try {
    return parse(localStorage.getItem(KEY));
  } catch {
    return []; // unreadable storage counts as empty
  }
}

let current = read();
setOwnScenarios(current.map(compileScenario));
const listeners = new Set<() => void>();

function store(next: OwnScenario[]) {
  current = next;
  setOwnScenarios(next.map(compileScenario));
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage unavailable: the scenarios last until the page is closed */
  }
  listeners.forEach((l) => l());
}

export const saveOwnScenario = (o: OwnScenario) => store(current.some((x) => x.id === o.id) ? current.map((x) => (x.id === o.id ? o : x)) : [...current, o]);
export const deleteOwnScenario = (id: string) => store(current.filter((x) => x.id !== id));

export function useOwnScenarios(): OwnScenario[] {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
}
