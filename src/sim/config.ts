import type {
  Battery,
  DieselGenerator,
  GridConnection,
  Inverter,
  LoadFeeder,
  PVArray,
  Transformer,
  WindTurbine,
  Controls,
  Overrides,
  EnergyCounters,
} from './types';

/** Site & physics constants. Tweak here to re-parameterise the twin. */
export const SITE = {
  name: 'Kalingo Renewable Microgrid',
  latitude: -13.9,
  longitude: 33.8,
  /** Day of year the simulation starts on (Dec 11 = 345, austral summer) */
  startDayOfYear: 345,
  /** Simulation starts at 06:00 */
  startHour: 0,
  nominalFrequency: 50,
  /** Three voltage levels: utility intertie, site distribution ring, consumers */
  utilityKV: 33,
  mediumKV: 11,
  nominalVoltageKV: 0.415,
  timezone: 'Local solar time',
  /** Grid emission factor used for CO₂ accounting, kg/kWh */
  gridEmissionFactor: 0.52,
  /** Diesel emission factor, kg CO₂ per litre */
  dieselEmissionPerL: 2.68,
  dieselPricePerL: 1.45,
  feedInTariff: 0.06,
} as const;

/** Time-of-use utility tariff, $/kWh by hour of day */
export function tariffAt(hour: number): number {
  if (hour >= 17 && hour < 21) return 0.28; // evening peak
  if (hour >= 7 && hour < 17) return 0.16; // standard
  return 0.09; // off-peak
}

export function tariffBand(hour: number): 'peak' | 'standard' | 'off-peak' {
  if (hour >= 17 && hour < 21) return 'peak';
  if (hour >= 7 && hour < 17) return 'standard';
  return 'off-peak';
}

const pv = (
  id: string,
  name: string,
  kWp: number,
  inverterId: string,
): PVArray => ({
  id,
  name,
  ratedKWp: kWp,
  modules: Math.round((kWp * 1000) / 550),
  tempCoeff: -0.0035,
  noct: 45,
  soiling: 0.02,
  inverterId,
  enabled: true,
  poaIrradiance: 0,
  cellTemp: 25,
  dcPowerKW: 0,
  status: 'standby',
});

const inv = (id: string, name: string, kW: number): Inverter => ({
  id,
  name,
  ratedKW: kW,
  peakEfficiency: 0.982,
  enabled: true,
  dcInKW: 0,
  acOutKW: 0,
  availableKW: 0,
  efficiency: 0,
  loadingPct: 0,
  clippingKW: 0,
  curtailedKW: 0,
  temperature: 25,
  status: 'standby',
});

const wt = (id: string, name: string): WindTurbine => ({
  id,
  name,
  ratedKW: 150,
  cutIn: 3,
  ratedSpeed: 12,
  cutOut: 25,
  rotorDiameter: 32,
  enabled: true,
  windSpeed: 0,
  powerKW: 0,
  availableKW: 0,
  rotorRpm: 0,
  status: 'standby',
});

const dg = (id: string, name: string, kW: number): DieselGenerator => ({
  id,
  name,
  ratedKW: kW,
  minLoadPct: 0.3,
  startupDelayS: 45,
  minRunS: 30 * 60,
  tankL: 2000,
  enabled: true,
  control: 'auto',
  state: 'off',
  powerKW: 0,
  fuelL: 1650,
  fuelRateLph: 0,
  runHours: 1243,
  stateTimerS: 0,
  status: 'standby',
});

export function createPVArrays(): PVArray[] {
  return [
    pv('pv-1', 'PV Array A · Rooftop', 400, 'inv-1'),
    pv('pv-2', 'PV Array B · Ground mount', 300, 'inv-2'),
    pv('pv-3', 'PV Array C · Carport', 200, 'inv-3'),
  ];
}

export function createInverters(): Inverter[] {
  return [
    inv('inv-1', 'INV-01 · Central 350 kW', 350),
    inv('inv-2', 'INV-02 · String 250 kW', 250),
    inv('inv-3', 'INV-03 · String 170 kW', 170),
  ];
}

export function createTurbines(): WindTurbine[] {
  return [wt('wt-1', 'WTG-01 · 150 kW'), wt('wt-2', 'WTG-02 · 150 kW')];
}

export function createBatteries(): Battery[] {
  return [
    {
      id: 'bess-1',
      name: 'BESS-01 · LFP 1.2 MWh',
      capacityKWh: 1200,
      maxChargeKW: 500,
      maxDischargeKW: 500,
      socMin: 0.1,
      socMax: 0.95,
      roundTripEff: 0.92,
      enabled: true,
      soc: 0.55,
      powerKW: 0,
      temperature: 26,
      cycles: 412,
      soh: 0.968,
      mode: 'idle',
      gridForming: false,
      status: 'online',
    },
  ];
}

export function createDiesels(): DieselGenerator[] {
  return [dg('dg-1', 'DG-01 · 300 kW', 300), dg('dg-2', 'DG-02 · 300 kW', 300)];
}

export function createTransformers(): Transformer[] {
  return [
    {
      id: 'tx-1',
      name: 'TX-01 · Grid intertie',
      ratedKVA: 1000,
      primaryKV: 33,
      secondaryKV: 11,
      noLoadLossKW: 1.1,
      fullLoadLossKW: 10.5,
      carries: 'grid',
      powerKW: 0,
      kvar: 0,
      loadingPct: 0,
      lossesKW: 0,
      oilTemp: 30,
      status: 'online',
    },
    {
      id: 'tx-2',
      name: 'TX-02 · Renewable step-up',
      ratedKVA: 1250,
      primaryKV: 0.415,
      secondaryKV: 11,
      noLoadLossKW: 1.3,
      fullLoadLossKW: 12.0,
      carries: 'generation',
      powerKW: 0,
      kvar: 0,
      loadingPct: 0,
      lossesKW: 0,
      oilTemp: 30,
      status: 'online',
    },
    {
      id: 'tx-3',
      name: 'TX-03 · Distribution',
      ratedKVA: 800,
      primaryKV: 11,
      secondaryKV: 0.415,
      noLoadLossKW: 0.9,
      fullLoadLossKW: 8.5,
      carries: 'load',
      powerKW: 0,
      kvar: 0,
      loadingPct: 0,
      lossesKW: 0,
      oilTemp: 30,
      status: 'online',
    },
    {
      id: 'tx-4',
      name: 'TX-04 · Battery step-up',
      ratedKVA: 630,
      primaryKV: 0.415,
      secondaryKV: 11,
      noLoadLossKW: 0.7,
      fullLoadLossKW: 6.5,
      carries: 'storage',
      powerKW: 0,
      kvar: 0,
      loadingPct: 0,
      lossesKW: 0,
      oilTemp: 30,
      status: 'online',
    },
    {
      id: 'tx-5',
      name: 'TX-05 · Diesel step-up',
      ratedKVA: 800,
      primaryKV: 0.415,
      secondaryKV: 11,
      noLoadLossKW: 0.9,
      fullLoadLossKW: 8.5,
      carries: 'diesel',
      powerKW: 0,
      kvar: 0,
      loadingPct: 0,
      lossesKW: 0,
      oilTemp: 30,
      status: 'online',
    },
  ];
}

export function createGrid(): GridConnection {
  return {
    name: 'Utility 33 kV line',
    nominalKV: 33,
    importLimitKW: 800,
    exportLimitKW: 400,
    available: true,
    breakerClosed: true,
    kvar: 0,
    resyncTimerS: 0,
    powerKW: 0,
    tariff: 0.16,
    status: 'online',
  };
}

export function createFeeders(): LoadFeeder[] {
  const f = (
    id: string,
    name: string,
    loadClass: LoadFeeder['loadClass'],
    profile: LoadFeeder['profile'],
    baseKW: number,
    powerFactor: number,
  ): LoadFeeder => ({ id, name, loadClass, profile, baseKW, powerFactor, breaker: 'closed', demandKW: 0, servedKW: 0, kvar: 0, shed: false });
  return [
    f('fd-1', 'District Hospital', 'critical', 'hospital', 120, 0.92),
    f('fd-2', 'Water Pumping Station', 'critical', 'water', 70, 0.84),
    f('fd-3', 'Residential Feeder North', 'essential', 'residential', 160, 0.95),
    f('fd-4', 'Commercial Centre', 'essential', 'commercial', 140, 0.91),
    f('fd-5', 'Agro-Processing Plant', 'deferrable', 'industrial', 150, 0.8),
    f('fd-6', 'Street Lighting & EV Chargers', 'deferrable', 'residential', 60, 0.96),
  ];
}

export const defaultControls: Controls = {
  strategy: 'self-consumption',
  reserveSoc: 0.3,
  exportAllowed: true,
  dieselAutoStart: true,
  loadShedding: true,
  pfCorrection: true,
  islandCommand: false,
};

export const defaultOverrides: Overrides = {
  cloudCover: null,
  windSpeed: null,
  loadMultiplier: 1,
  gridOutage: false,
};

export const emptyCounters = (): EnergyCounters => ({
  pv: 0,
  wind: 0,
  batteryOut: 0,
  batteryIn: 0,
  gridImport: 0,
  gridExport: 0,
  diesel: 0,
  load: 0,
  unserved: 0,
  curtailed: 0,
  fuelL: 0,
  cost: 0,
  co2Kg: 0,
});
