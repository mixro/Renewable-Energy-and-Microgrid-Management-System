import type { Battery, DieselGenerator, Inverter, PVArray, SimState, WindTurbine } from './types';

/** User-editable sizing of the plant (the twin's "as-designed" configuration). */
export interface PlantConfig {
  pvKWp: [number, number, number];
  /** DC/AC ratio used to size each PV inverter */
  dcAcRatio: number;
  windTurbines: number;
  windRatedKW: number;
  bessKWh: number;
  bessKW: number;
  bessRte: number;
  dieselUnits: number;
  dieselKW: number;
  importLimitKW: number;
  exportLimitKW: number;
  /** Scales every feeder's base demand */
  loadScale: number;
}

export const DEFAULT_PLANT: PlantConfig = {
  pvKWp: [400, 300, 200],
  dcAcRatio: 1.17,
  windTurbines: 2,
  windRatedKW: 150,
  bessKWh: 1200,
  bessKW: 500,
  bessRte: 0.92,
  dieselUnits: 2,
  dieselKW: 300,
  importLimitKW: 800,
  exportLimitKW: 400,
  loadScale: 1,
};

export const BASE_FEEDER_KW: Record<string, number> = { 'fd-1': 120, 'fd-2': 70, 'fd-3': 160, 'fd-4': 140, 'fd-5': 150, 'fd-6': 60 };

/** Standard distribution transformer ratings, kVA */
const KVA_SIZES = [100, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150];
const kvaFor = (kw: number, margin: number) => KVA_SIZES.find((k) => k >= kw * margin) ?? Math.ceil((kw * margin) / 500) * 500;

const PV_NAMES = ['PV Array A · Rooftop', 'PV Array B · Ground mount', 'PV Array C · Carport'];

/**
 * Rebuild the equipment lists for a new configuration, carrying over the
 * live operating state (SoC, temperatures, fuel, run hours) wherever an
 * asset still exists so the twin can be resized without a restart.
 */
export function applyPlantConfig(s: SimState, c: PlantConfig): SimState {
  const pvArrays: PVArray[] = c.pvKWp.map((kWp, i) => {
    const prev = s.pvArrays[i] ?? s.pvArrays[0];
    return { ...prev, id: `pv-${i + 1}`, name: PV_NAMES[i], ratedKWp: kWp, modules: Math.round((kWp * 1000) / 550), inverterId: `inv-${i + 1}` };
  });
  const inverters: Inverter[] = c.pvKWp.map((kWp, i) => {
    const prev = s.inverters[i] ?? s.inverters[0];
    const kw = Math.max(5, Math.round(kWp / c.dcAcRatio / 5) * 5);
    return { ...prev, id: `inv-${i + 1}`, name: `INV-0${i + 1} · ${i === 0 ? 'Central' : 'String'} ${kw} kW`, ratedKW: kw };
  });
  const tmplT = s.turbines[0];
  const turbines: WindTurbine[] = Array.from({ length: c.windTurbines }, (_, i) => ({
    ...(s.turbines[i] ?? tmplT),
    id: `wt-${i + 1}`,
    name: `WTG-0${i + 1} · ${c.windRatedKW} kW`,
    ratedKW: c.windRatedKW,
    rotorDiameter: Math.round(32 * Math.sqrt(c.windRatedKW / 150)),
  }));
  const b0 = s.batteries[0];
  const batteries: Battery[] = [
    {
      ...b0,
      name: `BESS-01 · LFP ${c.bessKWh >= 1000 ? `${(c.bessKWh / 1000).toFixed(1)} MWh` : `${c.bessKWh} kWh`}`,
      capacityKWh: c.bessKWh,
      maxChargeKW: c.bessKW,
      maxDischargeKW: c.bessKW,
      roundTripEff: c.bessRte,
    },
  ];
  const tmplD = s.diesels[0];
  const diesels: DieselGenerator[] = Array.from({ length: c.dieselUnits }, (_, i) => ({
    ...(s.diesels[i] ?? { ...tmplD, state: 'off', powerKW: 0, stateTimerS: 0, fuelL: tmplD.tankL * 0.8 }),
    id: `dg-${i + 1}`,
    name: `DG-0${i + 1} · ${c.dieselKW} kW`,
    ratedKW: c.dieselKW,
    tankL: Math.round((c.dieselKW / 300) * 2000),
  }));
  const feeders = s.feeders.map((f) => ({ ...f, baseKW: (BASE_FEEDER_KW[f.id] ?? f.baseKW) * c.loadScale }));
  const transformers = s.transformers.map((tx) => {
    if (tx.carries === 'grid') return { ...tx, ratedKVA: kvaFor(Math.max(c.importLimitKW, c.exportLimitKW), 1.2) };
    if (tx.carries === 'generation') {
      const gen = c.pvKWp.reduce((a, v) => a + v, 0) / c.dcAcRatio + c.windTurbines * c.windRatedKW;
      return { ...tx, ratedKVA: kvaFor(gen, 1.15) };
    }
    if (tx.carries === 'storage') return { ...tx, ratedKVA: kvaFor(c.bessKW, 1.2) };
    if (tx.carries === 'diesel') return { ...tx, ratedKVA: kvaFor(c.dieselUnits * c.dieselKW, 1.2) };
    const peak = Object.values(BASE_FEEDER_KW).reduce((a, v) => a + v, 0) * c.loadScale;
    return { ...tx, ratedKVA: kvaFor(peak, 1.3) };
  });
  return {
    ...s,
    pvArrays,
    inverters,
    turbines,
    batteries,
    diesels,
    feeders,
    transformers,
    grid: { ...s.grid, importLimitKW: c.importLimitKW, exportLimitKW: c.exportLimitKW },
  };
}

/** Plant figures for headlines. */
export function plantSummary(c: PlantConfig) {
  const pv = c.pvKWp.reduce((a, v) => a + v, 0);
  return {
    pvKWp: pv,
    windKW: c.windTurbines * c.windRatedKW,
    bessKWh: c.bessKWh,
    bessKW: c.bessKW,
    dieselKW: c.dieselUnits * c.dieselKW,
    peakLoadKW: Object.values(BASE_FEEDER_KW).reduce((a, v) => a + v, 0) * c.loadScale,
  };
}

const KEY = 'gridtwin.plant.v1';

export function loadPlantConfig(): PlantConfig {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    if (raw) return { ...DEFAULT_PLANT, ...JSON.parse(raw) };
  } catch {
    /* ignore corrupt storage */
  }
  return { ...DEFAULT_PLANT, pvKWp: [...DEFAULT_PLANT.pvKWp] };
}

export function savePlantConfig(c: PlantConfig) {
  try {
    localStorage.setItem(KEY, JSON.stringify(c));
  } catch {
    /* storage unavailable */
  }
}
