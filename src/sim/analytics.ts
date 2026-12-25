import { SITE, defaultOverrides, emptyCounters, tariffAt } from './config';
import { step } from './engine';
import { DAY, dayIndex, hourOfDay } from './time';
import type { DispatchStrategy, EnergyCounters, SimState } from './types';

export interface DailyRecord {
  day: number;
  e: EnergyCounters;
  peakLoad: number;
  minSoc: number;
  maxSoc: number;
  islandedH: number;
  dieselH: number;
}

export interface Kpis {
  loadKWh: number;
  renewableKWh: number;
  /** Share of served energy that came from PV + wind (directly or via storage) */
  renewableFraction: number;
  /** 1 − grid import / load */
  selfSufficiency: number;
  cost: number;
  baselineCost: number;
  savings: number;
  co2Kg: number;
  baselineCo2Kg: number;
  co2AvoidedKg: number;
  pvCapacityFactor: number;
  windCapacityFactor: number;
  batteryCycles: number;
  unservedKWh: number;
  curtailedKWh: number;
  dieselL: number;
  reliability: number;
}

export interface BacktestResult {
  strategy: DispatchStrategy;
  days: number;
  daily: DailyRecord[];
  kpis: Kpis;
}

export interface BacktestOptions {
  days: number;
  strategy?: DispatchStrategy;
  /** Optional utility outage: start (h after the backtest begins) and duration (h) */
  outage?: { startH: number; durationH: number };
}

/** Average energy-weighted tariff assumed for the "grid only" baseline. */
function baselineTariff(load: number, hours: number): number {
  return load * tariffAt(hours);
}

export function computeKpis(e: EnergyCounters, hours: number, s: SimState, cycles: number, baselineCost?: number): Kpis {
  const pvKWp = s.pvArrays.reduce((a, p) => a + p.ratedKWp, 0);
  const windKW = s.turbines.reduce((a, t) => a + t.ratedKW, 0);
  const renewable = e.pv + e.wind;
  const usedRenewable = Math.max(0, renewable - e.gridExport);
  const baselineCo2 = (e.load + e.unserved) * SITE.gridEmissionFactor;
  const bCost = baselineCost ?? (e.load + e.unserved) * 0.165;
  return {
    loadKWh: e.load,
    renewableKWh: renewable,
    renewableFraction: e.load > 0 ? Math.min(1, usedRenewable / e.load) : 0,
    selfSufficiency: e.load > 0 ? Math.max(0, 1 - e.gridImport / e.load) : 0,
    cost: e.cost,
    baselineCost: bCost,
    savings: bCost - e.cost,
    co2Kg: e.co2Kg,
    baselineCo2Kg: baselineCo2,
    co2AvoidedKg: baselineCo2 - e.co2Kg,
    pvCapacityFactor: hours > 0 ? e.pv / (pvKWp * hours) : 0,
    windCapacityFactor: hours > 0 ? e.wind / (windKW * hours) : 0,
    batteryCycles: cycles,
    unservedKWh: e.unserved,
    curtailedKWh: e.curtailed,
    dieselL: e.fuelL,
    reliability: e.load + e.unserved > 0 ? e.load / (e.load + e.unserved) : 1,
  };
}

const add = (a: EnergyCounters, b: EnergyCounters): EnergyCounters => {
  const out = { ...a };
  (Object.keys(a) as (keyof EnergyCounters)[]).forEach((k) => (out[k] = a[k] + b[k]));
  return out;
};

/**
 * Run the twin forward for N whole days from the next midnight, without
 * touching the live state. Weather comes from the same seeded stochastic
 * model, so different strategies see identical conditions.
 */
export function runBacktest(live: SimState, opts: BacktestOptions): BacktestResult {
  const dt = 300;
  const start = (dayIndex(live.t) + 1) * DAY;
  let s: SimState = {
    ...live,
    t: start,
    tick: 0,
    seed: live.seed + 17,
    scenario: null,
    overrides: { ...defaultOverrides },
    controls: { ...live.controls, strategy: opts.strategy ?? live.controls.strategy, islandCommand: false },
    faults: [],
    feeders: live.feeders.map((f) => ({ ...f, breaker: 'closed' })),
    grid: { ...live.grid, available: true, breakerClosed: true, resyncTimerS: 0 },
    batteries: live.batteries.map((b) => ({ ...b, soc: 0.5 })),
    diesels: live.diesels.map((d) => ({ ...d, fuelL: d.tankL, state: 'off', stateTimerS: 0 })),
    today: emptyCounters(),
    events: [],
    noise: { cloud: 0, wind: 0, temp: 0 },
  };
  const cycles0 = s.batteries[0].cycles;
  const daily: DailyRecord[] = [];
  let cur: DailyRecord = { day: 0, e: emptyCounters(), peakLoad: 0, minSoc: 1, maxSoc: 0, islandedH: 0, dieselH: 0 };
  let baseCost = 0;
  const steps = (opts.days * DAY) / dt;
  for (let k = 0; k < steps; k++) {
    const hoursIn = (k * dt) / 3600;
    const out = opts.outage && hoursIn >= opts.outage.startH && hoursIn < opts.outage.startH + opts.outage.durationH;
    if (out !== s.overrides.gridOutage) s = { ...s, overrides: { ...s.overrides, gridOutage: !!out } };
    const prevToday = s.today;
    const prevT = s.t;
    s = step(s, dt);
    if (dayIndex(s.t) !== dayIndex(prevT)) {
      cur.e = prevToday;
      daily.push(cur);
      cur = { day: dayIndex(s.t) - dayIndex(start), e: emptyCounters(), peakLoad: 0, minSoc: 1, maxSoc: 0, islandedH: 0, dieselH: 0 };
    }
    cur.e = s.today;
    cur.peakLoad = Math.max(cur.peakLoad, s.flows.demand);
    cur.minSoc = Math.min(cur.minSoc, s.batteries[0].soc);
    cur.maxSoc = Math.max(cur.maxSoc, s.batteries[0].soc);
    if (s.bus.mode !== 'grid-connected') cur.islandedH += dt / 3600;
    if (s.flows.diesel > 0) cur.dieselH += dt / 3600;
    baseCost += baselineTariff(s.flows.demand, hourOfDay(s.t)) * (dt / 3600);
  }
  if (daily.length < opts.days) daily.push(cur);
  const total = daily.reduce((a, r) => add(a, r.e), emptyCounters());
  return {
    strategy: s.controls.strategy,
    days: opts.days,
    daily,
    kpis: computeKpis(total, opts.days * 24, s, s.batteries[0].cycles - cycles0, baseCost),
  };
}
