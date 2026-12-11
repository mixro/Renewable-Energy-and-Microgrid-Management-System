import type { PVArray, Weather } from '../types';

/** Plane-of-array gain of a fixed, latitude-tilted array over horizontal. */
const TILT_GAIN = 1.06;
const DC_LOSSES = 0.03; // wiring, mismatch, LID

/** Faiman/NOCT cell temperature model. */
export function cellTemperature(ambient: number, poa: number, noct: number): number {
  return ambient + ((noct - 20) / 800) * poa;
}

/** DC output of a PV array at the maximum power point. */
export function stepPVArray(a: PVArray, w: Weather): PVArray {
  const poa = w.irradiance * TILT_GAIN;
  const cellTemp = cellTemperature(w.ambientTemp, poa, a.noct);
  const tempFactor = 1 + a.tempCoeff * (cellTemp - 25);
  const dc = a.enabled
    ? Math.max(0, a.ratedKWp * (poa / 1000) * tempFactor * (1 - a.soiling) * (1 - DC_LOSSES))
    : 0;
  return {
    ...a,
    poaIrradiance: poa,
    cellTemp,
    dcPowerKW: dc,
    status: !a.enabled ? 'offline' : dc > 0.5 ? 'online' : 'standby',
  };
}
