import { defaultOverrides, emptyCounters } from './config';
import { log } from './events';
import { DAY, dayIndex } from './time';
import { repairFaults } from './faults';
import type { FaultType, Severity, SimState } from './types';

export type ScenarioIcon = 'own' | 'clouds' | 'battery' | 'outage' | 'diesel' | 'storm' | 'blackstart';

export interface ScenarioStep {
  /** Sim-seconds after the scenario starts */
  at: number;
  title: string;
  narration: string;
  severity?: Severity;
  apply?: (s: SimState) => SimState;
}

export interface Scenario {
  id: string;
  title: string;
  summary: string;
  icon: ScenarioIcon;
  /** Hour of day the scenario starts at (the clock jumps forward to it) */
  startHour: number;
  durationS: number;
  /** Suggested simulation speed (sim-seconds per wall second) */
  speed: 60 | 300 | 900;
  learn: string[];
  setup: (s: SimState) => SimState;
  steps: ScenarioStep[];
  /** Equipment faults the script brings in, repaired when it ends */
  faults?: { type: FaultType; target: string }[];
}

const M = 60;
const H = 3600;

const overrides = (patch: Partial<SimState['overrides']>) => (s: SimState): SimState => ({ ...s, overrides: { ...s.overrides, ...patch } });
const controls = (patch: Partial<SimState['controls']>) => (s: SimState): SimState => ({ ...s, controls: { ...s.controls, ...patch } });
const battery = (patch: Partial<SimState['batteries'][number]>) => (s: SimState): SimState => ({
  ...s,
  batteries: s.batteries.map((b, i) => (i === 0 ? { ...b, ...patch } : b)),
});
const pipe = (...fns: Array<(s: SimState) => SimState>) => (s: SimState) => fns.reduce((x, f) => f(x), s);

export const SCENARIOS: Scenario[] = [
  {
    id: 'passing-clouds',
    title: 'Changing solar irradiance',
    summary: 'Cloud banks sweep across a clear midday sky. PV output collapses and recovers within minutes while the BESS and grid absorb the swings.',
    icon: 'clouds',
    startHour: 11,
    durationS: 80 * M,
    speed: 60,
    learn: ['PV ramp rates under cloud transients', 'BESS smoothing the net load', 'Grid exchange swinging between export and import'],
    setup: pipe(overrides({ cloudCover: 0.05 }), battery({ soc: 0.6 })),
    steps: [
      { at: 0, title: 'Clear sky', narration: 'Clear sky at 11:00: irradiance close to the clear-sky envelope, PV near peak output.' },
      { at: 10 * M, title: 'Cloud bank arrives', narration: 'Thick cloud bank (85 % cover) shades the arrays: irradiance drops by about two thirds.', severity: 'warning', apply: overrides({ cloudCover: 0.85 }) },
      { at: 25 * M, title: 'Break in the clouds', narration: 'Cloud thins to 20 %: PV ramps back up within one interval.', apply: overrides({ cloudCover: 0.2 }) },
      { at: 35 * M, title: 'Overcast', narration: 'Near-total overcast (95 %). The EMS discharges the BESS to keep grid import low.', severity: 'warning', apply: overrides({ cloudCover: 0.95 }) },
      { at: 50 * M, title: 'Scattered cloud', narration: 'Scattered cloud (40 %): intermittent production.', apply: overrides({ cloudCover: 0.4 }) },
      { at: 62 * M, title: 'Sky clears', narration: 'Sky clears: surplus PV goes back into the battery.', severity: 'success', apply: overrides({ cloudCover: 0.08 }) },
      { at: 80 * M, title: 'Weather model resumes', narration: 'Scenario complete: stochastic weather model resumes.', severity: 'success', apply: overrides({ cloudCover: null }) },
    ],
  },
  {
    id: 'battery-charging',
    title: 'Battery charging from solar surplus',
    summary: 'A low-demand sunny day with export disabled: surplus PV charges the BESS through its CC and CV phases until the EMS has to curtail.',
    icon: 'battery',
    startHour: 8,
    durationS: 7 * H,
    speed: 900,
    learn: ['Charge power limited by the PCS rating', 'Taper above 85 % SoC (CV phase)', 'Curtailment once storage is full and export is blocked'],
    setup: pipe(overrides({ cloudCover: 0.05, loadMultiplier: 0.7 }), controls({ exportAllowed: false, strategy: 'self-consumption' }), battery({ soc: 0.22 })),
    steps: [
      { at: 0, title: 'Low SoC, sunrise', narration: 'BESS at 22 % SoC; demand is 30 % below normal and export to the grid is disabled.' },
      { at: 1 * H, title: 'Surplus charging', narration: 'PV exceeds demand: the surplus is charging the BESS at up to its PCS rating.', severity: 'success' },
      { at: 3 * H, title: 'CV taper', narration: 'Above 85 % SoC the charge current tapers to protect the cells.' },
      { at: 4 * H, title: 'Curtailment', narration: 'Battery nearly full and export blocked: inverters are curtailed to keep the bus balanced.', severity: 'warning' },
      { at: 5 * H, title: 'Export re-enabled', narration: 'Export permission restored: curtailed energy now flows to the utility.', severity: 'success', apply: controls({ exportAllowed: true }) },
      { at: 7 * H, title: 'Normal operation', narration: 'Scenario complete: weather and demand return to normal.', severity: 'success', apply: overrides({ cloudCover: null, loadMultiplier: 1 }) },
    ],
  },
  {
    id: 'grid-failure',
    title: 'Grid failure at evening peak',
    summary: 'The utility feeder trips at 18:10 during the evening peak. The ATS islands the microgrid and the BESS forms the grid without dropping critical load.',
    icon: 'outage',
    startHour: 18,
    durationS: 3 * H + 20 * M,
    speed: 300,
    learn: ['Breaker opening and islanding in milliseconds', 'BESS switching from grid-following to grid-forming', 'Frequency transient and droop', '5-minute re-synchronisation'],
    setup: pipe(battery({ soc: 0.75 }), overrides({ cloudCover: null })),
    steps: [
      { at: 0, title: 'Evening peak', narration: 'Evening peak with the grid connected and the BESS at 75 %.' },
      { at: 10 * M, title: 'Utility trips', narration: 'Upstream fault: utility supply lost.', severity: 'critical', apply: overrides({ gridOutage: true }) },
      { at: 15 * M, title: 'Islanded operation', narration: 'Stable in island mode: the BESS sets voltage and frequency, and DG-01 supports it because peak demand is close to the BESS PCS rating.', severity: 'success' },
      { at: 3 * H, title: 'Utility restored', narration: 'Utility energised again: the stability timer starts before reconnection.', severity: 'info', apply: overrides({ gridOutage: false }) },
      { at: 3 * H + 20 * M, title: 'Back to normal', narration: 'Reconnected and synchronised: normal grid-connected operation.', severity: 'success' },
    ],
  },
  {
    id: 'auto-switching',
    title: 'Overnight outage: automatic source switching',
    summary: 'A long night-time outage drains the battery. The EMS auto-starts diesel gensets, sheds deferrable load and hands back when the grid returns.',
    icon: 'diesel',
    startHour: 20,
    durationS: 9 * H,
    speed: 900,
    learn: ['BESS → diesel hand-over at the SoC reserve', 'Second genset start on high deficit', 'Diesel cycle-charging the battery', 'Priority load shedding and restoration'],
    setup: pipe(battery({ soc: 0.45 }), controls({ dieselAutoStart: true, loadShedding: true }), overrides({ cloudCover: null, windSpeed: 3.5 })),
    steps: [
      { at: 0, title: 'Calm evening', narration: 'Calm, windless night with the BESS at 45 %.' },
      { at: 5 * M, title: 'Outage begins', narration: 'Utility outage: the BESS carries the whole microgrid.', severity: 'critical', apply: overrides({ gridOutage: true }) },
      { at: 30 * M, title: 'Source switching', narration: 'SoC has fallen through the outage reserve: the EMS auto-starts the gensets and hands the base load to diesel.', severity: 'warning' },
      { at: 4 * H, title: 'Diesel recharging', narration: 'Diesel runs at an efficient loading and recharges the battery with spare capacity.' },
      { at: 8 * H, title: 'Utility restored', narration: 'Grid returns: after re-synchronisation the gensets cool down and stop.', severity: 'success', apply: overrides({ gridOutage: false }) },
      { at: 9 * H, title: 'Complete', narration: 'Scenario complete: the wind model resumes.', severity: 'success', apply: overrides({ windSpeed: null }) },
    ],
  },
  {
    id: 'storm',
    title: 'Storm front',
    summary: 'A storm brings heavy overcast and gale-force wind. Turbines hit cut-out, a line fault islands the site and the EMS rides through.',
    icon: 'storm',
    startHour: 13,
    durationS: 4 * H,
    speed: 300,
    learn: ['Wind turbine high-wind cut-out', 'Loss of PV under storm cloud', 'Islanding with reduced renewable support'],
    setup: pipe(battery({ soc: 0.65 }), overrides({ cloudCover: 0.5, windSpeed: 11 })),
    steps: [
      { at: 0, title: 'Front approaching', narration: 'Storm front approaching: wind rising, sky darkening.' },
      { at: 20 * M, title: 'Gusts strengthen', narration: 'Wind at 18 m/s: turbines at rated power, pitch-regulated.', apply: overrides({ windSpeed: 18, cloudCover: 0.85 }) },
      { at: 45 * M, title: 'Cut-out', narration: 'Gusts exceed 25 m/s: turbines feather and park for protection.', severity: 'warning', apply: overrides({ windSpeed: 27, cloudCover: 0.97 }) },
      { at: 60 * M, title: 'Line fault', narration: 'Lightning on the 33 kV line: the protection trips the intertie and the site islands.', severity: 'critical', apply: overrides({ gridOutage: true }) },
      { at: 2 * H, title: 'Storm passes', narration: 'Storm passes: wind drops back into the generating range.', severity: 'success', apply: overrides({ windSpeed: 13, cloudCover: 0.6 }) },
      { at: 3 * H, title: 'Line repaired', narration: 'Line crew clears the fault: utility restored.', severity: 'success', apply: overrides({ gridOutage: false }) },
      { at: 4 * H, title: 'Complete', narration: 'Scenario complete: weather model resumes.', severity: 'success', apply: overrides({ windSpeed: null, cloudCover: null }) },
    ],
  },
  {
    id: 'black-start',
    title: 'Black start with BESS out of service',
    summary: 'With the battery isolated for maintenance, a grid outage blacks out the site. A diesel genset black-starts the bus and the BESS rejoins later.',
    icon: 'blackstart',
    startHour: 22,
    durationS: 3 * H + 30 * M,
    speed: 60,
    learn: ['Blackout when no grid-forming source exists', 'Diesel black start sequence', 'Grid-forming role transfer from diesel to BESS'],
    setup: pipe(battery({ enabled: false, soc: 0.5 }), overrides({ cloudCover: null })),
    steps: [
      { at: 0, title: 'BESS in maintenance', narration: 'BESS isolated for maintenance: only the grid can form the bus.', severity: 'warning' },
      { at: 5 * M, title: 'Grid lost', narration: 'Utility fails with no grid-forming source: inverters trip on anti-islanding, site goes dark.', severity: 'critical', apply: overrides({ gridOutage: true }) },
      { at: 8 * M, title: 'Diesel energises bus', narration: 'DG-01 cranks, reaches rated speed and energises the dead bus: loads are re-picked.' },
      { at: 60 * M, title: 'BESS back in service', narration: 'Maintenance complete: the BESS rejoins and takes over grid-forming from the diesel.', severity: 'success', apply: battery({ enabled: true }) },
      { at: 3 * H, title: 'Utility restored', narration: 'Utility restored: synchronising to the grid.', severity: 'success', apply: overrides({ gridOutage: false }) },
      { at: 3 * H + 30 * M, title: 'Complete', narration: 'Scenario complete.', severity: 'success' },
    ],
  },
];

/** Scenarios made by the user, next to the built-in ones */
let ownScenarios: Scenario[] = [];
export const setOwnScenarios = (list: Scenario[]) => {
  ownScenarios = list;
};

export const getScenario = (id: string) => SCENARIOS.find((x) => x.id === id) ?? ownScenarios.find((x) => x.id === id);

/** Move the clock forward to the next occurrence of `hour`. */
export function teleportToHour(s: SimState, hour: number): SimState {
  let t = dayIndex(s.t) * DAY + hour * 3600;
  if (t <= s.t) t = s.t - t < 1800 ? s.t : t + DAY;
  const newDay = dayIndex(t) !== dayIndex(s.t);
  return { ...s, t, today: newDay ? emptyCounters() : s.today };
}

function cleanup(s0: SimState): SimState {
  const script = s0.scenario ? getScenario(s0.scenario.id) : undefined;
  const s = (script?.faults ?? []).reduce((x, f) => repairFaults(x, f.type, f.target), s0);
  return {
    ...s,
    scenario: null,
    overrides: { ...defaultOverrides },
    controls: { ...s.controls, exportAllowed: true, islandCommand: false },
    batteries: s.batteries.map((b) => ({ ...b, enabled: true })),
  };
}

export function startScenario(s0: SimState, id: string, guided = false): SimState {
  const sc = getScenario(id);
  if (!sc) return s0;
  let s = s0.scenario ? cleanup(s0) : s0;
  s = teleportToHour({ ...s, overrides: { ...defaultOverrides }, controls: { ...s.controls, islandCommand: false }, grid: { ...s.grid } }, sc.startHour);
  s = sc.setup(s);
  s = { ...s, scenario: { id, startT: s.t, nextStep: 0, guided } };
  s = log(s, 'info', 'Scenario', `Started “${sc.title}”`);
  return guided ? nextStage(s) : s;
}

export function stopScenario(s: SimState): SimState {
  if (!s.scenario) return s;
  const sc = getScenario(s.scenario.id);
  return log(cleanup(s), 'info', 'Scenario', `Stopped “${sc?.title ?? s.scenario.id}”: normal operation restored`);
}

/** Script time at which the stage after the present one is due. */
export function stageDueAt(sc: Scenario, nextStep: number): number {
  return nextStep < sc.steps.length ? sc.steps[nextStep].at : sc.durationS;
}

/** Sim-seconds the present stage still needs before the following one makes sense. */
export function stageRemaining(s: SimState): number {
  const sc = s.scenario ? getScenario(s.scenario.id) : undefined;
  return sc ? Math.max(0, stageDueAt(sc, s.scenario!.nextStep) - (s.t - s.scenario!.startT)) : 0;
}

/** Start the following stage now, or finish the scenario after the last one. */
export function nextStage(s0: SimState): SimState {
  const sc = s0.scenario ? getScenario(s0.scenario.id) : undefined;
  if (!sc || !s0.scenario) return s0;
  const k = s0.scenario.nextStep;
  if (k >= sc.steps.length) return log(cleanup(s0), 'success', 'Scenario', `Completed “${sc.title}”`);
  const st = sc.steps[k];
  const s = st.apply ? st.apply(s0) : s0;
  return log({ ...s, scenario: { ...s0.scenario, startT: s0.t - st.at, nextStep: k + 1 } }, st.severity ?? 'info', 'Scenario', `${st.title} · ${st.narration}`);
}

/** Hand a running scenario over to the user or back to the clock. */
export function setGuided(s: SimState, guided: boolean): SimState {
  const sc = s.scenario ? getScenario(s.scenario.id) : undefined;
  if (!sc || !s.scenario || s.scenario.guided === guided) return s;
  // after a long wait the clock goes on with the next stage, not with several at once
  const elapsed = Math.min(s.t - s.scenario.startT, stageDueAt(sc, s.scenario.nextStep));
  return { ...s, scenario: { ...s.scenario, guided, startT: s.t - elapsed } };
}

/** Called by the engine at the start of each step: fire any due scenario actions. */
export function advanceScenario(s0: SimState): SimState {
  if (!s0.scenario) return s0;
  const sc = getScenario(s0.scenario.id);
  if (!sc) return { ...s0, scenario: null };
  if (s0.scenario.guided) return s0;
  let s = s0;
  let next = s.scenario!.nextStep;
  const elapsed = s.t - s.scenario!.startT;
  while (next < sc.steps.length && sc.steps[next].at <= elapsed) {
    const st = sc.steps[next];
    if (st.apply) s = st.apply(s);
    s = log(s, st.severity ?? 'info', 'Scenario', `${st.title} · ${st.narration}`);
    next++;
  }
  s = { ...s, scenario: { ...s.scenario!, nextStep: next } };
  if (next >= sc.steps.length && elapsed >= sc.durationS) {
    s = log({ ...cleanup(s) }, 'success', 'Scenario', `Completed “${sc.title}”`);
  }
  return s;
}
