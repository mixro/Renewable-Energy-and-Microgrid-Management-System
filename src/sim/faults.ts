import type { ActiveFault, FaultType, SimState } from './types';

export const findFault = (s: Pick<SimState, 'faults'>, type: FaultType, target?: string): ActiveFault | undefined =>
  s.faults.find((f) => f.type === type && (target === undefined || f.target === target));

/** Put an equipment fault into the plant. The physics reacts from the next step on. */
export function injectFault(s: SimState, type: FaultType, target: string): SimState {
  if (findFault(s, type, target)) return s;
  const fault: ActiveFault = { type, target };
  if (type === 'pyranometer') fault.value = s.weather.irradiance;
  return { ...s, faults: [...s.faults, fault] };
}

/** Repair one kind of fault, on one part or on all, or every fault, and reset what protection had tripped. */
export function repairFaults(s: SimState, type?: FaultType, target?: string): SimState {
  const fixed = s.faults.filter((f) => (!type || f.type === type) && (target === undefined || f.target === target));
  const feeders = new Set(fixed.filter((f) => f.type === 'feeder-earth').map((f) => f.target));
  return {
    ...s,
    faults: s.faults.filter((f) => !fixed.includes(f)),
    feeders: s.feeders.map((f) => (feeders.has(f.id) && f.breaker === 'tripped' ? { ...f, breaker: 'closed' } : f)),
  };
}
