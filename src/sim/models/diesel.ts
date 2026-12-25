import type { DieselGenerator } from '../types';

/** Willans-line fuel model (L/h) widely used for diesel gensets. */
export function dieselFuelRate(powerKW: number, ratedKW: number): number {
  if (powerKW <= 0) return 0;
  return 0.08415 * ratedKW + 0.246 * powerKW;
}

/** Specific fuel consumption in L/kWh at a given loading. */
export function dieselSFC(loading: number, ratedKW: number): number {
  const p = Math.max(0.01, loading) * ratedKW;
  return dieselFuelRate(p, ratedKW) / p;
}

export const dieselAvailableKW = (d: DieselGenerator) => (d.state === 'running' ? d.ratedKW : 0);

/**
 * Advance the genset state machine. `wantRun` is the controller's request;
 * manual control overrides it. With `failToStart` the engine cranks but never fires. Start-up takes `startupDelayS` (crank, sync).
 */
export function stepDieselState(d: DieselGenerator, wantRun: boolean, dtS: number, ignoreMinRun = false, failToStart = false): DieselGenerator {
  if (!d.enabled || d.fuelL <= 0) {
    return { ...d, state: d.fuelL <= 0 ? 'fault' : 'off', powerKW: 0, fuelRateLph: 0, stateTimerS: 0, status: d.fuelL <= 0 ? 'fault' : 'offline' };
  }
  const run = d.control === 'manual-on' ? true : d.control === 'manual-off' ? false : wantRun;
  let { state, stateTimerS } = d;
  stateTimerS += dtS;
  switch (state) {
    case 'off':
    case 'fault':
      if (state === 'fault' && failToStart) break;
      if (state === 'fault' && !run) state = 'off';
      if (run) {
        state = 'starting';
        stateTimerS = 0;
      }
      break;
    case 'starting':
      if (!run) {
        state = 'off';
        stateTimerS = 0;
      } else if (stateTimerS >= d.startupDelayS) {
        state = failToStart ? 'fault' : 'running';
        stateTimerS = 0;
      }
      break;
    case 'running':
      // respect minimum run time in auto mode to avoid short-cycling
      if (!run && (d.control !== 'auto' || ignoreMinRun || stateTimerS >= d.minRunS)) {
        state = 'cooldown';
        stateTimerS = 0;
      }
      break;
    case 'cooldown':
      if (run) {
        state = 'running';
        stateTimerS = 0;
      } else if (stateTimerS >= 120) {
        state = 'off';
        stateTimerS = 0;
      }
      break;
  }
  return { ...d, state, stateTimerS };
}

/** Apply the dispatched electrical output and burn fuel. */
export function applyDieselOutput(d: DieselGenerator, powerKW: number, dtS: number): DieselGenerator {
  const running = d.state === 'running';
  const p = running ? Math.min(d.ratedKW, Math.max(powerKW, d.minLoadPct * d.ratedKW)) : 0;
  const idle = d.state === 'cooldown' || d.state === 'starting';
  const rate = running ? dieselFuelRate(p, d.ratedKW) : idle ? 0.08415 * d.ratedKW * 0.6 : 0;
  const fuelL = Math.max(0, d.fuelL - (rate * dtS) / 3600);
  return {
    ...d,
    powerKW: p,
    fuelRateLph: rate,
    fuelL,
    runHours: d.runHours + (running || idle ? dtS / 3600 : 0),
    status: running ? 'online' : d.state === 'fault' ? 'fault' : 'standby',
  };
}
