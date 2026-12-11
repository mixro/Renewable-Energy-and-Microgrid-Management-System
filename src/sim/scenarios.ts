import type { SimState } from './types';

/** Scenario runner (scripted what-if timelines). Filled in by the scenarios module. */
export function advanceScenario(s: SimState): SimState {
  return s;
}
