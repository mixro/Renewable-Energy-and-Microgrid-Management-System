/**
 * Core domain types for the microgrid digital twin.
 *
 * Sign conventions (all powers in kW, energies in kWh):
 *  - Battery power  > 0 = discharging into the bus, < 0 = charging from the bus
 *  - Grid power     > 0 = importing from the utility, < 0 = exporting to it
 */

export type ComponentStatus =
  | 'online'
  | 'standby'
  | 'offline'
  | 'fault'
  | 'curtailed'
  | 'stopped';

export interface Weather {
  /** Global horizontal irradiance actually reaching the site, W/m² */
  irradiance: number;
  /** Clear-sky irradiance for the current sun position, W/m² */
  clearSky: number;
  /** Solar elevation angle, degrees */
  sunElevation: number;
  /** Cloud cover fraction 0..1 */
  cloudCover: number;
  /** Ambient temperature, °C */
  ambientTemp: number;
  /** Hub-height wind speed, m/s */
  windSpeed: number;
}

export interface PVArray {
  id: string;
  name: string;
  ratedKWp: number;
  modules: number;
  /** Power temperature coefficient, 1/°C (negative) */
  tempCoeff: number;
  /** Nominal operating cell temperature, °C */
  noct: number;
  soiling: number;
  inverterId: string;
  enabled: boolean;
  // live values
  poaIrradiance: number;
  cellTemp: number;
  dcPowerKW: number;
  status: ComponentStatus;
}

export interface Inverter {
  id: string;
  name: string;
  ratedKW: number;
  peakEfficiency: number;
  enabled: boolean;
  // live
  dcInKW: number;
  acOutKW: number;
  /** Power the inverter could have delivered without curtailment */
  availableKW: number;
  efficiency: number;
  loadingPct: number;
  clippingKW: number;
  curtailedKW: number;
  temperature: number;
  status: ComponentStatus;
}

export interface WindTurbine {
  id: string;
  name: string;
  ratedKW: number;
  cutIn: number;
  ratedSpeed: number;
  cutOut: number;
  rotorDiameter: number;
  enabled: boolean;
  // live
  windSpeed: number;
  powerKW: number;
  availableKW: number;
  rotorRpm: number;
  status: ComponentStatus;
}

export type BatteryMode = 'charging' | 'discharging' | 'idle';

export interface Battery {
  id: string;
  name: string;
  capacityKWh: number;
  maxChargeKW: number;
  maxDischargeKW: number;
  socMin: number;
  socMax: number;
  roundTripEff: number;
  enabled: boolean;
  // live
  soc: number;
  powerKW: number;
  temperature: number;
  cycles: number;
  soh: number;
  mode: BatteryMode;
  gridForming: boolean;
  status: ComponentStatus;
}

export type DieselState = 'off' | 'starting' | 'running' | 'cooldown' | 'fault';
export type DieselControl = 'auto' | 'manual-on' | 'manual-off';

export interface DieselGenerator {
  id: string;
  name: string;
  ratedKW: number;
  minLoadPct: number;
  startupDelayS: number;
  minRunS: number;
  tankL: number;
  enabled: boolean;
  control: DieselControl;
  // live
  state: DieselState;
  powerKW: number;
  fuelL: number;
  fuelRateLph: number;
  runHours: number;
  stateTimerS: number;
  status: ComponentStatus;
}

export interface Transformer {
  id: string;
  name: string;
  ratedKVA: number;
  primaryKV: number;
  secondaryKV: number;
  noLoadLossKW: number;
  fullLoadLossKW: number;
  /** Which flow this transformer carries */
  carries: 'grid' | 'load' | 'generation' | 'storage' | 'diesel';
  // live
  powerKW: number;
  /** Reactive power through the transformer, kvar */
  kvar: number;
  loadingPct: number;
  lossesKW: number;
  oilTemp: number;
  status: ComponentStatus;
}

export interface GridConnection {
  name: string;
  nominalKV: number;
  importLimitKW: number;
  exportLimitKW: number;
  // live
  available: boolean;
  breakerClosed: boolean;
  /** Reactive power supplied by the utility, kvar */
  kvar: number;
  /** Sim-seconds the grid must stay healthy before re-synchronisation */
  resyncTimerS: number;
  powerKW: number;
  tariff: number;
  status: ComponentStatus;
}

export type LoadClass = 'critical' | 'essential' | 'deferrable';
/** Position of a circuit breaker. A tripped breaker was opened by protection. */
export type BreakerState = 'closed' | 'open' | 'tripped';
export type LoadProfile = 'residential' | 'commercial' | 'industrial' | 'hospital' | 'water';

export interface LoadFeeder {
  id: string;
  name: string;
  loadClass: LoadClass;
  profile: LoadProfile;
  baseKW: number;
  /** Displacement power factor of the connected equipment (lagging) */
  powerFactor: number;
  breaker: BreakerState;
  // live
  demandKW: number;
  servedKW: number;
  /** Reactive power drawn while served, kvar */
  kvar: number;
  shed: boolean;
}

export type BusMode = 'grid-connected' | 'islanded' | 'blackout';

export interface BusState {
  mode: BusMode;
  formingSource: 'grid' | 'battery' | 'diesel' | 'none';
  frequency: number;
  voltagePu: number;
  /** Decaying disturbance used to animate switching transients (ticks) */
  transient: number;
}

export interface PowerFlows {
  pv: number;
  wind: number;
  batteryDischarge: number;
  batteryCharge: number;
  gridImport: number;
  gridExport: number;
  diesel: number;
  load: number;
  demand: number;
  losses: number;
  curtailed: number;
  unserved: number;
}

/** Reactive power balance on the load board, kvar (lagging positive). */
export interface ReactiveState {
  load: number;
  capacitor: number;
  /** What is left for the grid or the grid-forming source to supply */
  source: number;
  /** Power factor seen upstream of the capacitor bank */
  powerFactor: number;
}

export interface EnergyCounters {
  pv: number;
  wind: number;
  batteryOut: number;
  batteryIn: number;
  gridImport: number;
  gridExport: number;
  diesel: number;
  load: number;
  unserved: number;
  curtailed: number;
  fuelL: number;
  cost: number;
  co2Kg: number;
}

export type Severity = 'info' | 'success' | 'warning' | 'critical';

export interface SimEvent {
  id: number;
  t: number;
  severity: Severity;
  source: string;
  message: string;
}

export type DispatchStrategy = 'self-consumption' | 'cost-optimal' | 'resilience';

export interface Controls {
  strategy: DispatchStrategy;
  /** SoC (0..1) kept in reserve for outages while grid-connected */
  reserveSoc: number;
  exportAllowed: boolean;
  dieselAutoStart: boolean;
  loadShedding: boolean;
  /** Automatic power factor correction (switched capacitor bank) */
  pfCorrection: boolean;
  /** Operator order to run as an island although the utility is healthy */
  islandCommand: boolean;
}

/** What-if inputs applied on top of the physical models. `null` = model decides. */
export interface Overrides {
  cloudCover: number | null;
  windSpeed: number | null;
  loadMultiplier: number;
  gridOutage: boolean;
}

export type FaultType =
  | 'inv-trip'
  | 'inv-fan'
  | 'pv-soiling'
  | 'wt-trip'
  | 'wt-yaw'
  | 'bess-trip'
  | 'bess-cooling'
  | 'dg-nostart'
  | 'dg-leak'
  | 'feeder-earth'
  | 'tx-cooling'
  | 'sync-fail'
  | 'pyranometer'
  | 'cap-bank';

/** An equipment fault that is currently present in the plant. */
export interface ActiveFault {
  type: FaultType;
  /** Id of the affected asset, for example `inv-2` */
  target: string;
  /** Reading frozen by a sensor fault */
  value?: number;
}

export interface ScenarioRun {
  id: string;
  /** Script time is counted from here. A guided run moves it when a stage starts early or late. */
  startT: number;
  /** Stages wait for the user instead of the clock */
  guided: boolean;
  nextStep: number;
}

export interface SimState {
  /** Simulation time, seconds since the epoch of the simulation (day 0, 00:00) */
  t: number;
  tick: number;
  seed: number;
  weather: Weather;
  pvArrays: PVArray[];
  inverters: Inverter[];
  turbines: WindTurbine[];
  batteries: Battery[];
  diesels: DieselGenerator[];
  transformers: Transformer[];
  grid: GridConnection;
  feeders: LoadFeeder[];
  bus: BusState;
  flows: PowerFlows;
  reactive: ReactiveState;
  faults: ActiveFault[];
  today: EnergyCounters;
  total: EnergyCounters;
  events: SimEvent[];
  eventSeq: number;
  controls: Controls;
  overrides: Overrides;
  scenario: ScenarioRun | null;
  /** Hidden stochastic weather process state */
  noise: { cloud: number; wind: number; temp: number };
}

/** Compact sample stored in the rolling history buffer for charts. */
export interface HistoryPoint {
  t: number;
  irradiance: number;
  clearSky: number;
  windSpeed: number;
  pv: number;
  wind: number;
  battery: number;
  grid: number;
  diesel: number;
  load: number;
  demand: number;
  soc: number;
  frequency: number;
  voltage: number;
  curtailed: number;
  unserved: number;
}
