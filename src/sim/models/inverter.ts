import { clamp } from '../random';
import type { Inverter } from '../types';

/**
 * Inverter loss model: P_loss = P0 + k·P_out², calibrated so that the
 * curve peaks near the rated peak efficiency at ~40% load (typical for
 * transformerless PV inverters) and drops off sharply at very low load.
 */
export function inverterEfficiency(loading: number, peak: number): number {
  if (loading <= 0.005) return 0;
  const p0 = 0.004; // no-load loss, per-unit
  const k = (1 - peak) * 0.6; // conduction losses
  const pOut = loading;
  const loss = p0 + k * pOut * pOut + (1 - peak) * 0.4 * pOut;
  return clamp(pOut / (pOut + loss), 0, peak);
}

/** Heat-sink temperature where the inverter starts to protect itself by limiting power. */
export const DERATE_START_C = 65;

/**
 * Convert DC input into AC output honouring the AC rating (clipping) and an
 * optional curtailment set-point from the energy management system.
 */
export function stepInverter(
  inv: Inverter,
  dcInKW: number,
  setpointKW: number | null,
  ambient: number,
  dtS: number,
  /** Heat-sink rise at full load; much higher when the cooling fan has failed */
  tempRise = 28,
): Inverter {
  if (!inv.enabled) {
    return { ...inv, dcInKW, acOutKW: 0, availableKW: 0, efficiency: 0, loadingPct: 0, clippingKW: 0, curtailedKW: 0, status: 'offline' };
  }
  const eta = inverterEfficiency(Math.min(dcInKW / inv.ratedKW, 1.2), inv.peakEfficiency);
  const rawAc = dcInKW * eta;
  const limit = inv.ratedKW * clamp(1 - (inv.temperature - DERATE_START_C) / 25, 0.3, 1);
  const available = Math.min(rawAc, limit);
  const clipping = Math.max(0, rawAc - limit);
  const ac = setpointKW === null ? available : clamp(setpointKW, 0, available);
  const curtailed = available - ac;
  const loading = ac / inv.ratedKW;
  // first-order heat-sink temperature
  const target = ambient + tempRise * loading;
  const k = 1 - Math.exp(-dtS / 900);
  const temperature = inv.temperature + (target - inv.temperature) * k;
  return {
    ...inv,
    dcInKW,
    acOutKW: ac,
    availableKW: available,
    efficiency: ac > 0 ? eta : 0,
    loadingPct: loading * 100,
    clippingKW: clipping,
    curtailedKW: curtailed,
    temperature,
    status: ac > 0.5 ? (curtailed > 1 ? 'curtailed' : 'online') : 'standby',
  };
}
