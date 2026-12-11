import type { WindTurbine } from '../types';

/** Power curve: cubic between cut-in and rated speed, flat to cut-out. */
export function windPowerCurve(v: number, t: Pick<WindTurbine, 'cutIn' | 'ratedSpeed' | 'cutOut' | 'ratedKW'>): number {
  if (v < t.cutIn || v >= t.cutOut) return 0;
  if (v >= t.ratedSpeed) return t.ratedKW;
  const num = v ** 3 - t.cutIn ** 3;
  const den = t.ratedSpeed ** 3 - t.cutIn ** 3;
  return t.ratedKW * (num / den);
}

export function stepTurbine(t: WindTurbine, windSpeed: number, setpointKW: number | null): WindTurbine {
  // Small per-turbine wake / turbulence offset so the two machines differ
  const v = Math.max(0, windSpeed * (t.id.endsWith('2') ? 0.94 : 1));
  if (!t.enabled) return { ...t, windSpeed: v, powerKW: 0, availableKW: 0, rotorRpm: 0, status: 'offline' };
  if (v >= t.cutOut) return { ...t, windSpeed: v, powerKW: 0, availableKW: 0, rotorRpm: 0, status: 'stopped' };
  const available = windPowerCurve(v, t);
  const power = setpointKW === null ? available : Math.min(available, Math.max(0, setpointKW));
  const tsr = 7; // tip-speed ratio
  const rpm = v >= t.cutIn ? Math.min(42, ((tsr * v) / (t.rotorDiameter / 2)) * (60 / (2 * Math.PI))) : 0;
  return {
    ...t,
    windSpeed: v,
    availableKW: available,
    powerKW: power,
    rotorRpm: rpm,
    status: power > 0.5 ? (available - power > 1 ? 'curtailed' : 'online') : 'standby',
  };
}
