import {
  SITE,
  createBatteries,
  createDiesels,
  createFeeders,
  createGrid,
  createInverters,
  createPVArrays,
  createTransformers,
  createTurbines,
  defaultControls,
  defaultOverrides,
  emptyCounters,
  tariffAt,
  tariffBand,
} from './config';
import { batteryLimits, stepBattery } from './models/battery';
import { applyDieselOutput, stepDieselState } from './models/diesel';
import { stepInverter } from './models/inverter';
import { profileAt } from './models/load';
import { stepPVArray } from './models/pv';
import { capacitorKvar, kvarOf, powerFactorOf } from './models/reactive';
import { stepTransformer } from './models/transformer';
import { stepTurbine } from './models/wind';
import { clamp, gaussian, mulberry32 } from './random';
import { advanceScenario } from './scenarios';
import { log } from './events';
import { findFault } from './faults';
import { dayIndex, hourOfDay } from './time';
import type {
  BusState,
  EnergyCounters,
  HistoryPoint,
  Inverter,
  LoadFeeder,
  PowerFlows,
  Severity,
  SimState,
  WindTurbine,
} from './types';
import { stepWeather } from './weather';


export { log };

export function createInitialState(seed = 20261211): SimState {
  const base: SimState = {
    t: SITE.startHour * 3600,
    tick: 0,
    seed,
    weather: { irradiance: 0, clearSky: 0, sunElevation: 0, cloudCover: 0.3, ambientTemp: 22, windSpeed: 6 },
    pvArrays: createPVArrays(),
    inverters: createInverters(),
    turbines: createTurbines(),
    batteries: createBatteries(),
    diesels: createDiesels(),
    transformers: createTransformers(),
    grid: createGrid(),
    feeders: createFeeders(),
    bus: { mode: 'grid-connected', formingSource: 'grid', frequency: 50, voltagePu: 1, transient: 0 },
    flows: emptyFlows(),
    reactive: { load: 0, capacitor: 0, source: 0, powerFactor: 1 },
    faults: [],
    today: emptyCounters(),
    total: emptyCounters(),
    events: [],
    eventSeq: 0,
    controls: { ...defaultControls },
    overrides: { ...defaultOverrides },
    scenario: null,
    noise: { cloud: 0, wind: 0, temp: 0 },
  };
  const s = log(base, 'success', 'EMS', 'Digital twin initialised · grid-connected · self-consumption strategy');
  // run a zero-length step so every live value is populated
  return step(s, 1);
}

function emptyFlows(): PowerFlows {
  return { pv: 0, wind: 0, batteryDischarge: 0, batteryCharge: 0, gridImport: 0, gridExport: 0, diesel: 0, load: 0, demand: 0, losses: 0, curtailed: 0, unserved: 0 };
}

const SHED_ORDER: Record<LoadFeeder['loadClass'], number> = { deferrable: 0, essential: 1, critical: 2 };

/**
 * Advance the whole microgrid by dt seconds.
 *
 * The step is split into: (1) environment, (2) available resources,
 * (3) energy-management dispatch, (4) component physics, (5) bus
 * quality and accounting. It is a pure function of the previous state.
 */
export function step(prev: SimState, dtS: number): SimState {
  const rand = mulberry32(prev.seed * 7919 + prev.tick * 104729);
  const pending: Array<[Severity, string, string]> = [];
  const emit = (sev: Severity, src: string, msg: string) => pending.push([sev, src, msg]);

  // ── 0. scripted scenario actions ─────────────────────────────────────────
  let s: SimState = advanceScenario(prev);
  const { controls, overrides } = s;
  const t = s.t + dtS;
  const hour = hourOfDay(t);

  // ── 1. environment ──────────────────────────────────────────────────────
  const { weather, noise } = stepWeather(s, t, dtS, rand, overrides);
  const has = (type: Parameters<typeof findFault>[1], target?: string) => findFault(s, type, target) !== undefined;

  // ── 2. demand ───────────────────────────────────────────────────────────
  const demandOf = (f: LoadFeeder) =>
    Math.max(0, f.baseKW * profileAt(f.profile, hour) * overrides.loadMultiplier * (1 + 0.025 * gaussian(rand)));
  let feeders = s.feeders.map((f) => {
    const trips = f.breaker === 'closed' && s.bus.mode !== 'blackout' && has('feeder-earth', f.id);
    if (trips) emit('critical', f.name, 'Earth-fault protection (50N/51N) operated · feeder breaker tripped');
    return { ...f, demandKW: demandOf(f), breaker: trips ? ('tripped' as const) : f.breaker };
  });
  const totalDemand = feeders.reduce((a, f) => a + f.demandKW, 0);
  // only feeders with a closed breaker load the network
  const demand = feeders.reduce((a, f) => a + (f.breaker === 'closed' ? f.demandKW : 0), 0);
  const lossesEstimate = s.flows.losses;

  // ── 3. available resources ──────────────────────────────────────────────
  const pvArrays = s.pvArrays.map((a) =>
    has('pv-soiling', a.id) ? { ...stepPVArray({ ...a, soiling: 0.38 }, weather), soiling: a.soiling } : stepPVArray(a, weather),
  );
  const dcFor = (invId: string) => pvArrays.filter((a) => a.inverterId === invId).reduce((x, a) => x + a.dcPowerKW, 0);
  const runInverter = (inv: Inverter, setpoint: number | null): Inverter => {
    const rise = has('inv-fan', inv.id) ? 85 : 28;
    if (!has('inv-trip', inv.id)) return stepInverter(inv, dcFor(inv.id), setpoint, weather.ambientTemp, dtS, rise);
    const off = stepInverter({ ...inv, enabled: false }, dcFor(inv.id), setpoint, weather.ambientTemp, dtS, rise);
    return { ...off, enabled: inv.enabled, status: inv.enabled ? 'fault' : 'offline' };
  };
  const invAvail = s.inverters.map((inv) => runInverter(inv, null));
  const pvAvail = invAvail.reduce((x, i) => x + i.availableKW, 0);
  const runTurbine = (w: WindTurbine, setpoint: number | null): WindTurbine => {
    if (has('wt-trip', w.id)) return { ...stepTurbine({ ...w, enabled: false }, weather.windSpeed, setpoint), enabled: w.enabled, status: w.enabled ? 'fault' : 'offline' };
    if (!has('wt-yaw', w.id)) return stepTurbine(w, weather.windSpeed, setpoint);
    // the nacelle points 35° away from the wind: the rotor only sees part of it
    const seen = stepTurbine(w, weather.windSpeed * Math.cos((35 * Math.PI) / 180), setpoint);
    return { ...seen, windSpeed: stepTurbine(w, weather.windSpeed, null).windSpeed };
  };
  const turbAvail = s.turbines.map((w) => runTurbine(w, null));
  const windAvail = turbAvail.reduce((x, w) => x + w.availableKW, 0);
  const renewable = pvAvail + windAvail;

  const bessTripped = has('bess-trip');
  const battery0 = bessTripped ? { ...s.batteries[0], enabled: false } : s.batteries[0];
  const lim = batteryLimits(battery0, dtS);
  const eta = Math.sqrt(battery0.roundTripEff);
  const hours = dtS / 3600;
  const aboveReserve = (soc: number) =>
    Math.max(0, Math.min(lim.maxDischarge, ((battery0.soc - soc) * battery0.capacityKWh * eta) / hours));

  // ── 4. grid & automatic transfer switch ─────────────────────────────────
  let grid = { ...s.grid };
  let transient = s.bus.transient * 0.72;
  const gridHealthy = !overrides.gridOutage;
  if (grid.available && !gridHealthy) {
    grid.available = false;
    grid.resyncTimerS = 0;
    emit('critical', 'Grid', 'Utility grid failure detected · under-voltage on 33 kV intertie');
    if (grid.breakerClosed) {
      grid.breakerClosed = false;
      transient = 1;
      emit('warning', 'Protection', 'Loss of mains (27, 81R) · main breaker CB-01 opened in 80 ms · microgrid islanded');
    }
  } else if (!grid.available && gridHealthy) {
    grid.available = true;
    grid.resyncTimerS = 0;
    emit('info', 'Grid', 'Utility voltage restored · 5 min stability timer started');
  }
  if (grid.breakerClosed && controls.islandCommand) {
    grid.breakerClosed = false;
    transient = Math.max(transient, 0.25);
    emit('info', 'EMS', 'Planned islanding on operator command · CB-01 opened');
  }
  if (grid.breakerClosed || controls.islandCommand) grid.resyncTimerS = 0;
  else if (grid.available) {
    const before = grid.resyncTimerS;
    grid.resyncTimerS += dtS;
    if (has('sync-fail')) {
      grid.resyncTimerS = Math.min(299, grid.resyncTimerS);
      if (before < 299 && grid.resyncTimerS >= 299) emit('warning', 'Protection', 'Sync-check relay (25) gives no permission to close CB-01');
    }
    if (grid.resyncTimerS >= 300) {
      grid.breakerClosed = true;
      transient = Math.max(transient, 0.45);
      emit('success', 'Protection', 'Synchronised to utility (Δf < 0.1 Hz, Δφ < 10°) · CB-01 closed · grid-connected');
    }
  }
  const connected = grid.breakerClosed;
  grid.tariff = tariffAt(hour);

  // ── 5. diesel auto-start logic ──────────────────────────────────────────
  const anyDieselRunning = s.diesels.some((d) => d.state === 'running' || d.state === 'starting');
  const net0 = demand + lossesEstimate - renewable;
  const battOk = battery0.enabled && battery0.soc > battery0.socMin + 0.005;
  let wantDiesel = false;
  let dieselUnits = 1;
  // how many gensets a deficit needs, with hysteresis so units don't short-cycle
  const unitKW = s.diesels[0]?.ratedKW ?? 1;
  const runningNow = s.diesels.filter((d) => d.state === 'running' || d.state === 'starting').length;
  const unitsFor = (need: number) => {
    let u = Math.max(1, Math.ceil(need / (unitKW * 0.9)));
    if (runningNow > u && need > (runningNow - 1) * unitKW * 0.5) u = runningNow;
    return Math.min(u, s.diesels.length);
  };
  if (controls.dieselAutoStart) {
    if (!connected) {
      const startCond =
        !battOk || battery0.soc < controls.reserveSoc || net0 > lim.maxDischarge * 0.95;
      const stopCond = battOk && battery0.soc > Math.min(0.9, controls.reserveSoc + 0.25) && net0 < lim.maxDischarge * 0.5;
      wantDiesel = anyDieselRunning ? !stopCond : startCond;
      const need = Math.max(0, net0 - (battOk && battery0.soc > controls.reserveSoc ? lim.maxDischarge : 0)) + (battery0.soc < controls.reserveSoc ? 150 : 0);
      dieselUnits = unitsFor(need);
    } else {
      // peak-shaving backup when the import limit would be exceeded
      const deficit = net0 - aboveReserve(controls.reserveSoc) - grid.importLimitKW;
      wantDiesel = anyDieselRunning ? deficit > -100 : deficit > 0;
      dieselUnits = unitsFor(deficit);
    }
  }
  // once back on the grid, gensets hand over immediately instead of waiting out the minimum run
  // a set that failed to start is skipped, so the next one takes its place (N+1)
  const ready = s.diesels.filter((d) => d.enabled && d.fuelL > 0 && d.control !== 'manual-off' && !(d.state === 'fault' && has('dg-nostart', d.id)));
  const called = new Set(ready.slice(0, dieselUnits).map((d) => d.id));
  let diesels = s.diesels.map((d) => stepDieselState(d, wantDiesel && called.has(d.id), dtS, connected, has('dg-nostart', d.id)));
  diesels.forEach((d, i) => {
    const p = s.diesels[i];
    if (p.state !== d.state) {
      if (d.state === 'starting') emit('warning', d.name.split(' ·')[0], 'Auto-start command · cranking and warming up');
      if (d.state === 'running') emit('success', d.name.split(' ·')[0], 'Running at 50 Hz · breaker closed onto bus');
      if (d.state === 'cooldown') emit('info', d.name.split(' ·')[0], 'Load transferred · cooling down before stop');
      if (d.state === 'off' && p.state === 'cooldown') emit('info', d.name.split(' ·')[0], 'Stopped · standby');
      if (d.state === 'fault') emit('critical', d.name.split(' ·')[0], d.fuelL <= 0 ? 'Fault · fuel exhausted' : 'Fail to start · overcrank lock-out after three attempts');
    }
  });
  const runningDiesels = diesels.filter((d) => d.state === 'running');
  const dieselMax = runningDiesels.reduce((x, d) => x + d.ratedKW, 0);
  const dieselMin = runningDiesels.reduce((x, d) => x + d.ratedKW * d.minLoadPct, 0);

  // ── 6. energy management dispatch ───────────────────────────────────────
  let battP = 0; // + discharge
  let gridP = 0; // + import
  let dieselP = 0;
  let curtail = 0;
  let deficit = 0;
  let formingSource: BusState['formingSource'] = 'grid';
  const load = demand + lossesEstimate;

  if (connected) {
    const net = load - renewable;
    const band = tariffBand(hour);
    if (controls.strategy === 'cost-optimal' && band === 'off-peak' && hour < 5 && battery0.soc < 0.9) {
      battP = -Math.min(lim.maxCharge, battery0.maxChargeKW * 0.5);
    } else if (controls.strategy === 'cost-optimal' && band === 'peak') {
      battP = Math.min(Math.max(net, 0), aboveReserve(controls.reserveSoc));
      if (net < 0) battP = -Math.min(-net, lim.maxCharge);
    } else if (controls.strategy === 'resilience') {
      const target = Math.max(0.8, controls.reserveSoc);
      if (battery0.soc < target) battP = -Math.min(lim.maxCharge, Math.max(-net, battery0.maxChargeKW * 0.4));
      else if (net > 0) battP = Math.min(net, aboveReserve(target));
      else battP = -Math.min(-net, lim.maxCharge);
    } else {
      // self-consumption
      battP = net > 0 ? Math.min(net, aboveReserve(controls.reserveSoc)) : -Math.min(-net, lim.maxCharge);
    }
    let residual = net - battP; // + needs import, - surplus
    if (residual >= 0) {
      gridP = Math.min(residual, grid.importLimitKW);
      residual -= gridP;
      if (residual > 0 && dieselMax > 0) {
        dieselP = clamp(residual, dieselMin, dieselMax);
        residual -= dieselP;
      } else if (dieselMax > 0) {
        dieselP = dieselMin;
        residual -= dieselP;
      }
      if (residual < 0) {
        // diesel minimum loading pushes surplus back: reduce import
        gridP = Math.max(-grid.exportLimitKW, gridP + residual);
        residual = 0;
      }
      deficit = Math.max(0, residual);
    } else {
      const surplus = -residual;
      const exp = controls.exportAllowed ? Math.min(surplus, grid.exportLimitKW) : 0;
      gridP = -exp;
      curtail = surplus - exp;
    }
    formingSource = 'grid';
  } else {
    // Islanded: the BESS (or a diesel) must form the grid voltage & frequency
    const battForming = battOk;
    formingSource = battForming ? 'battery' : runningDiesels.length ? 'diesel' : 'none';
    if (formingSource === 'none') {
      // blackout: grid-following inverters cannot energise a dead bus
      curtail = renewable;
      deficit = load;
    } else {
      const net = load - renewable;
      if (dieselMax > 0) {
        const chargeWish = battForming && battery0.soc < Math.min(0.9, controls.reserveSoc + 0.25) ? lim.maxCharge * 0.8 : 0;
        dieselP = clamp(net + chargeWish, dieselMin, dieselMax);
      }
      let residual = net - dieselP; // battery must cover
      if (battForming) {
        battP = clamp(residual, -lim.maxCharge, lim.maxDischarge);
        residual -= battP;
      }
      if (residual < 0) curtail = Math.min(renewable, -residual);
      else deficit = residual;
    }
  }

  // ── 7. load shedding (deferrable first, critical last) ──────────────────
  const prevShed = new Map(s.feeders.map((f) => [f.id, f.shed]));
  let toShed = deficit;
  if (formingSource === 'none') {
    feeders = feeders.map((f) => ({ ...f, shed: f.breaker === 'closed', servedKW: 0 }));
  } else if (controls.loadShedding && toShed > 0.5) {
    const order = feeders.filter((f) => f.breaker === 'closed').sort(
      (a, b) => SHED_ORDER[a.loadClass] - SHED_ORDER[b.loadClass] || b.demandKW - a.demandKW,
    );
    const shedIds = new Set<string>();
    for (const f of order) {
      if (toShed <= 0.5 || f.loadClass === 'critical') break;
      shedIds.add(f.id);
      toShed -= f.demandKW;
    }
    // over-shedding produces a surplus that the battery absorbs or we curtail
    if (toShed < 0) {
      const extra = -toShed;
      const absorb = Math.min(extra, lim.maxCharge + battP);
      battP -= Math.max(0, absorb);
      curtail += Math.max(0, extra - Math.max(0, absorb));
    }
    feeders = feeders.map((f) => ({ ...f, shed: shedIds.has(f.id), servedKW: shedIds.has(f.id) || f.breaker !== 'closed' ? 0 : f.demandKW }));
    deficit = Math.max(0, toShed);
  } else {
    feeders = feeders.map((f) => ({ ...f, shed: false, servedKW: f.breaker === 'closed' ? f.demandKW : 0 }));
  }
  if (deficit > 0.5 && formingSource !== 'none') {
    // proportional brown-out of the remaining feeders
    const served = feeders.reduce((a, f) => a + f.servedKW, 0);
    const k = served > 0 ? Math.max(0, (served - deficit) / served) : 0;
    feeders = feeders.map((f) => ({ ...f, servedKW: f.servedKW * k }));
  }
  feeders.forEach((f) => {
    const was = prevShed.get(f.id);
    if (formingSource === 'none' || s.bus.mode === 'blackout') return;
    if (f.shed && !was) emit('warning', 'Load control', `Shed ${f.name} (${f.loadClass}) · ${f.demandKW.toFixed(0)} kW`);
    if (!f.shed && was) emit('success', 'Load control', `Restored ${f.name}`);
  });

  // ── 8. component physics with dispatched set-points ─────────────────────
  curtail = clamp(curtail, 0, renewable);
  const renewableFactor = renewable > 0 ? (renewable - curtail) / renewable : 0;
  const inverters = s.inverters.map((inv, i) =>
    runInverter(inv, invAvail[i].availableKW * renewableFactor),
  );
  const turbines = s.turbines.map((w, i) => runTurbine(w, turbAvail[i].availableKW * renewableFactor));
  inverters.forEach((inv, i) => {
    if (inv.status === 'fault' && s.inverters[i].status !== 'fault') emit('critical', inv.name.split(' ·')[0], 'Inverter tripped · AC output lost');
  });
  turbines.forEach((w, i) => {
    if (w.status === 'fault' && s.turbines[i].status !== 'fault') emit('critical', w.name.split(' ·')[0], 'Turbine tripped · rotor braked');
  });
  const pvOut = inverters.reduce((x, i) => x + i.acOutKW, 0);
  const windOut = turbines.reduce((x, w) => x + w.powerKW, 0);

  const batteries = s.batteries.map((b, i) =>
    i === 0 && !bessTripped ? stepBattery(b, battP, weather.ambientTemp, dtS, !connected && formingSource === 'battery', has('bess-cooling') ? 28 : 0) : b,
  );
  if (bessTripped) {
    if (s.batteries[0].status !== 'fault') emit('critical', 'BESS', 'Battery management system opened the DC contactors · storage lost');
    batteries[0] = { ...batteries[0], powerKW: 0, mode: 'idle', gridForming: false, status: 'fault' };
  }
  const dieselShare = (d: (typeof diesels)[number]) => (d.state === 'running' && dieselMax > 0 ? (dieselP * d.ratedKW) / dieselMax : 0);
  diesels = diesels.map((d) => applyDieselOutput(d, dieselShare(d), dtS));
  const dieselOut = diesels.reduce((x, d) => x + d.powerKW, 0);

  feeders = feeders.map((f) => ({ ...f, kvar: kvarOf(f.servedKW, f.powerFactor) }));
  const served = feeders.reduce((a, f) => a + f.servedKW, 0);
  // reactive power: loads draw it, the capacitor bank covers part, the grid or the forming source the rest
  const loadKvar = feeders.reduce((a, f) => a + f.kvar, 0);
  const capKvar = controls.pfCorrection && !has('cap-bank') ? capacitorKvar(served, loadKvar) : 0;
  const sourceKvar = loadKvar - capKvar;
  const reactive = { load: loadKvar, capacitor: capKvar, source: sourceKvar, powerFactor: powerFactorOf(served, sourceKvar) };
  // close the energy balance through the slack (grid when connected)
  if (connected) {
    const balance = served + lossesEstimate - pvOut - windOut - battP - dieselOut;
    gridP = clamp(balance, -grid.exportLimitKW - 50, grid.importLimitKW + 50);
  } else {
    gridP = 0;
  }
  grid = { ...grid, powerKW: gridP, kvar: connected ? sourceKvar : 0, status: !grid.available ? 'fault' : connected ? 'online' : 'standby' };

  const energised = formingSource !== 'none';
  const transformers = s.transformers.map((tx) => {
    const [p, q] = {
      grid: [gridP, sourceKvar],
      load: [served, sourceKvar],
      generation: [pvOut + windOut, 0],
      storage: [battP, formingSource === 'battery' ? sourceKvar : 0],
      diesel: [dieselOut, formingSource === 'diesel' ? sourceKvar : 0],
    }[tx.carries];
    const on = tx.carries === 'grid' ? connected : energised;
    return stepTransformer(tx, p, q, weather.ambientTemp, on, dtS, has('tx-cooling', tx.id) ? 1.75 : 1);
  });
  const losses = transformers.reduce((x, tx) => x + tx.lossesKW, 0) + 0.012 * served;

  // ── 9. bus quality (frequency / voltage) ────────────────────────────────
  let frequency: number = SITE.nominalFrequency;
  let voltagePu = 1;
  if (!energised) {
    frequency = 0;
    voltagePu = 0;
  } else if (connected) {
    frequency = 50 + 0.012 * gaussian(rand) - 0.25 * transient;
    voltagePu = 1.0 + 0.004 * gaussian(rand) - 0.02 * Math.min(1, gridP / grid.importLimitKW) - 0.01 * (sourceKvar / 200) - 0.04 * transient;
  } else {
    // droop: f = f0 - m·P (forming source), plus switching transient
    const formingLoad =
      formingSource === 'battery' ? battP / Math.max(1, battery0.maxDischargeKW) : dieselOut / Math.max(1, dieselMax);
    frequency = 50 - 0.25 * formingLoad + 0.02 * gaussian(rand) - 1.4 * transient;
    voltagePu = 0.995 + 0.006 * gaussian(rand) - 0.025 * Math.abs(formingLoad) - 0.01 * (sourceKvar / 200) - 0.12 * transient;
    if (deficit > 1) frequency -= 0.3;
  }
  const bus: BusState = {
    mode: !energised ? 'blackout' : connected ? 'grid-connected' : 'islanded',
    formingSource,
    frequency,
    voltagePu,
    transient,
  };
  if (bus.mode !== s.bus.mode) {
    if (bus.mode === 'islanded' && formingSource === 'battery')
      emit('success', 'BESS', 'Switched to grid-forming (V/f) mode · critical loads ride through');
    if (bus.mode === 'islanded' && formingSource === 'diesel') emit('success', 'EMS', 'Bus re-energised by diesel genset · black start complete');
    if (bus.mode === 'blackout') emit('critical', 'EMS', 'Blackout · no grid-forming source available');
    if (bus.mode === 'grid-connected' && s.bus.mode !== 'grid-connected') emit('info', 'BESS', 'Returned to grid-following (P/Q) mode');
  } else if (bus.mode === 'islanded' && formingSource !== s.bus.formingSource) {
    emit('warning', 'EMS', `Grid-forming role transferred to ${formingSource === 'diesel' ? 'diesel genset' : 'BESS'}`);
  }

  // ── 10. battery & resource alerts ───────────────────────────────────────
  const b1 = batteries[0];
  if (b1.soc < controls.reserveSoc && battery0.soc >= controls.reserveSoc)
    emit('warning', 'BESS', `State of charge below reserve (${Math.round(controls.reserveSoc * 100)} %)`);
  if (b1.soc <= b1.socMin + 0.005 && battery0.soc > b1.socMin + 0.005) emit('critical', 'BESS', 'Minimum SoC reached · discharge inhibited');
  if (b1.soc >= b1.socMax - 0.005 && battery0.soc < b1.socMax - 0.005) emit('success', 'BESS', 'Fully charged · switching to float');
  turbines.forEach((w, i) => {
    if (w.status === 'stopped' && s.turbines[i].status !== 'stopped') emit('warning', w.name.split(' ·')[0], `High-wind cut-out at ${w.windSpeed.toFixed(1)} m/s · rotor parked`);
    if (s.turbines[i].status === 'stopped' && w.status !== 'stopped') emit('info', w.name.split(' ·')[0], 'Wind below cut-out · resuming generation');
  });
  if (curtail > 25 && s.flows.curtailed <= 25) emit('info', 'EMS', 'Renewable curtailment active · surplus cannot be stored or exported');

  // ── 11. accounting ──────────────────────────────────────────────────────
  const flows: PowerFlows = {
    pv: pvOut,
    wind: windOut,
    batteryDischarge: Math.max(0, battP),
    batteryCharge: Math.max(0, -battP),
    gridImport: Math.max(0, gridP),
    gridExport: Math.max(0, -gridP),
    diesel: dieselOut,
    load: served,
    demand: totalDemand,
    losses,
    curtailed: curtail,
    unserved: Math.max(0, totalDemand - served),
  };
  const fuelUsed = diesels.reduce((x, d, i) => x + (s.diesels[i].fuelL - d.fuelL), 0);
  const accumulate = (c: EnergyCounters): EnergyCounters => ({
    pv: c.pv + flows.pv * hours,
    wind: c.wind + flows.wind * hours,
    batteryOut: c.batteryOut + flows.batteryDischarge * hours,
    batteryIn: c.batteryIn + flows.batteryCharge * hours,
    gridImport: c.gridImport + flows.gridImport * hours,
    gridExport: c.gridExport + flows.gridExport * hours,
    diesel: c.diesel + flows.diesel * hours,
    load: c.load + flows.load * hours,
    unserved: c.unserved + flows.unserved * hours,
    curtailed: c.curtailed + flows.curtailed * hours,
    fuelL: c.fuelL + fuelUsed,
    cost:
      c.cost +
      flows.gridImport * hours * grid.tariff -
      flows.gridExport * hours * SITE.feedInTariff +
      fuelUsed * SITE.dieselPricePerL,
    co2Kg: c.co2Kg + flows.gridImport * hours * SITE.gridEmissionFactor + fuelUsed * SITE.dieselEmissionPerL,
  });
  const newDay = dayIndex(t) !== dayIndex(s.t);
  const leakL = (40 * dtS) / 3600;
  diesels = diesels.map((d) => (has('dg-leak', d.id) ? { ...d, fuelL: Math.max(0, d.fuelL - leakL) } : d));
  // a stuck irradiance sensor changes the reading, not the sun
  const sensor = findFault(s, 'pyranometer');

  s = {
    ...s,
    t,
    tick: s.tick + 1,
    weather: sensor ? { ...weather, irradiance: sensor.value ?? weather.irradiance } : weather,
    noise,
    pvArrays,
    inverters,
    turbines,
    batteries,
    diesels,
    transformers,
    grid,
    feeders,
    bus,
    flows,
    reactive,
    today: accumulate(newDay ? emptyCounters() : s.today),
    total: accumulate(s.total),
  };
  if (newDay) s = log(s, 'info', 'EMS', 'New operating day · daily energy counters reset');
  for (const [sev, src, msg] of pending) s = log(s, sev, src, msg);
  return s;
}

export function toHistoryPoint(s: SimState): HistoryPoint {
  const b = s.batteries[0];
  return {
    t: s.t,
    irradiance: s.weather.irradiance,
    clearSky: s.weather.clearSky,
    windSpeed: s.weather.windSpeed,
    pv: s.flows.pv,
    wind: s.flows.wind,
    battery: b.powerKW,
    grid: s.grid.powerKW,
    diesel: s.flows.diesel,
    load: s.flows.load,
    demand: s.flows.demand,
    soc: b.soc * 100,
    frequency: s.bus.frequency,
    voltage: s.bus.voltagePu,
    curtailed: s.flows.curtailed,
    unserved: s.flows.unserved,
  };
}

/** Run the model forward without UI (used to pre-fill history on load). */
export function fastForward(s: SimState, seconds: number, dtS = 300): { state: SimState; points: HistoryPoint[] } {
  let state = s;
  const points: HistoryPoint[] = [];
  for (let k = 0; k < seconds / dtS; k++) {
    state = step(state, dtS);
    points.push(toHistoryPoint(state));
  }
  return { state, points };
}

export const renewableShare = (f: PowerFlows) => {
  const supply = f.pv + f.wind + f.batteryDischarge + f.gridImport + f.diesel;
  return supply > 0 ? (f.pv + f.wind + f.batteryDischarge * 0.85) / supply : 0;
};
