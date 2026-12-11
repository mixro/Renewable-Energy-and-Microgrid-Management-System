import type { Severity, SimEvent, SimState } from './types';

const MAX_EVENTS = 400;

/** Append an event to the sequence-of-events log (newest first). */
export function log(s: SimState, severity: Severity, source: string, message: string): SimState {
  const ev: SimEvent = { id: s.eventSeq + 1, t: s.t, severity, source, message };
  return { ...s, events: [ev, ...s.events].slice(0, MAX_EVENTS), eventSeq: s.eventSeq + 1 };
}
