import type { FaultType, SimState } from './types';

export interface FaultInfo {
  type: FaultType;
  name: string;
  /** What to expect after the fault starts */
  effect: string;
  /** Parts of the present plant that can have it */
  parts: (s: SimState) => { id: string; name: string }[];
}

const only = (id: string, name: string) => () => [{ id, name }];

export const FAULTS: FaultInfo[] = [
  { type: 'inv-trip', name: 'Inverter trips', effect: 'Its panels still see the sun, but no power reaches the network.', parts: (s) => s.inverters },
  { type: 'inv-fan', name: 'Inverter fan fails', effect: 'The inverter gets hot and limits its power within about an hour of strong sun.', parts: (s) => s.inverters },
  { type: 'pv-soiling', name: 'Solar array covered with dust', effect: 'This array gives about a third less than its neighbours.', parts: (s) => s.pvArrays },
  { type: 'wt-trip', name: 'Wind turbine trips', effect: 'The rotor brakes and stops.', parts: (s) => s.turbines },
  { type: 'wt-yaw', name: 'Yaw drive stuck', effect: 'The rotor no longer faces the wind and loses almost half of its power.', parts: (s) => s.turbines },
  { type: 'bess-trip', name: 'Battery trips', effect: 'The battery gives and takes no power. In an island this can cause a blackout.', parts: (s) => s.batteries },
  { type: 'bess-cooling', name: 'Battery cooling fails', effect: 'The cells heat up under load, and above 45 °C the battery limits its power.', parts: (s) => s.batteries },
  { type: 'dg-nostart', name: 'Genset does not start', effect: 'It shows only when the genset is needed, for example in an outage with a low battery.', parts: (s) => s.diesels },
  { type: 'dg-leak', name: 'Fuel leak', effect: 'The tank loses about 40 litres per hour, even with the engine off.', parts: (s) => s.diesels },
  { type: 'feeder-earth', name: 'Earth fault on a feeder', effect: 'The feeder breaker trips and these consumers go dark.', parts: (s) => s.feeders },
  { type: 'tx-cooling', name: 'Transformer cooling fails', effect: 'The oil temperature rises slowly over some hours, although the load is normal.', parts: (s) => s.transformers },
  { type: 'sync-fail', name: 'Sync-check relay blocks', effect: 'It shows after an outage: the site stays an island although the utility is back.', parts: only('cb-01', 'Main breaker CB-01') },
  { type: 'pyranometer', name: 'Irradiance sensor stuck', effect: 'The measured sun stays at one value while the solar power changes.', parts: only('met', 'Weather station') },
  { type: 'cap-bank', name: 'Capacitor bank fails', effect: 'The power factor falls and the cables carry more current.', parts: only('cap', 'Capacitor bank') },
];

export const faultInfo = (type: string) => FAULTS.find((f) => f.type === type);

export const partName = (s: SimState, type: string, id: string) =>
  faultInfo(type)?.parts(s).find((p) => p.id === id)?.name ?? id;
