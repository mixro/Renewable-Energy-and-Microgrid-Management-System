import type { BreakerState, Controls, Overrides, SimState } from '@/sim/types';

type Fn = (s: SimState) => SimState;

export const setControl =
  <K extends keyof Controls>(key: K, value: Controls[K]): Fn =>
  (s) => ({ ...s, controls: { ...s.controls, [key]: value } });

export const setOverride =
  <K extends keyof Overrides>(key: K, value: Overrides[K]): Fn =>
  (s) => ({ ...s, overrides: { ...s.overrides, [key]: value } });

/** Open or close one consumer feeder breaker. */
export const setFeederBreaker =
  (id: string, breaker: BreakerState): Fn =>
  (s) => ({ ...s, feeders: s.feeders.map((f) => (f.id === id ? { ...f, breaker } : f)) });

type ListKey = 'pvArrays' | 'inverters' | 'turbines' | 'batteries' | 'diesels';

/** Patch one asset in one of the equipment lists by id. */
export const patchAsset =
  <K extends ListKey>(list: K, id: string, patch: Partial<SimState[K][number]>): Fn =>
  (s) => ({
    ...s,
    [list]: (s[list] as Array<{ id: string }>).map((a) => (a.id === id ? { ...a, ...patch } : a)),
  });
