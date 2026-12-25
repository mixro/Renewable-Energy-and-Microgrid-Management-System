import { clamp } from '../random';
import type { Battery } from '../types';

/**
 * Power the battery can deliver (discharge, +) or absorb (charge, -) over the
 * next dt seconds without violating its SoC window, with CC/CV-style taper.
 */
export function batteryLimits(b: Battery, dtS: number): { maxDischarge: number; maxCharge: number } {
  if (!b.enabled) return { maxDischarge: 0, maxCharge: 0 };
  const eta = Math.sqrt(b.roundTripEff);
  const hours = dtS / 3600;
  const eAvail = Math.max(0, (b.soc - b.socMin) * b.capacityKWh);
  const eRoom = Math.max(0, (b.socMax - b.soc) * b.capacityKWh);
  // taper charging above 85% SoC and discharging below 20%
  const chargeTaper = b.soc > 0.85 ? clamp((b.socMax - b.soc) / (b.socMax - 0.85), 0.05, 1) : 1;
  const dischargeTaper = b.soc < 0.2 ? clamp((b.soc - b.socMin) / (0.2 - b.socMin), 0, 1) : 1;
  // the battery management system limits current when the cells run hot
  const heat = clamp(1 - (b.temperature - 45) / 15, 0.2, 1);
  return {
    maxDischarge: Math.min(b.maxDischargeKW * dischargeTaper * b.soh * heat, (eAvail * eta) / hours),
    maxCharge: Math.min(b.maxChargeKW * chargeTaper * b.soh * heat, eRoom / eta / hours),
  };
}

/** Apply a power command (+ discharge / - charge) for dt seconds. */
export function stepBattery(b: Battery, powerKW: number, ambient: number, dtS: number, gridForming: boolean, extraHeat = 0): Battery {
  if (!b.enabled) return { ...b, powerKW: 0, mode: 'idle', status: 'offline', gridForming: false };
  const eta = Math.sqrt(b.roundTripEff);
  const hours = dtS / 3600;
  const dE = powerKW >= 0 ? -(powerKW / eta) * hours : -powerKW * eta * hours;
  const soc = clamp(b.soc + dE / b.capacityKWh, 0, 1);
  const cycles = b.cycles + Math.abs(dE) / (2 * b.capacityKWh);
  // ~0.004 % SoH per equivalent full cycle (LFP)
  const soh = Math.max(0.6, b.soh - (Math.abs(dE) / (2 * b.capacityKWh)) * 0.00004);
  const cRate = Math.abs(powerKW) / b.capacityKWh;
  const target = ambient + 2 + 18 * cRate + extraHeat;
  const temperature = b.temperature + (target - b.temperature) * (1 - Math.exp(-dtS / 1800));
  const mode = powerKW > 1 ? 'discharging' : powerKW < -1 ? 'charging' : 'idle';
  return { ...b, soc, cycles, soh, temperature, powerKW, mode, gridForming, status: 'online' };
}
