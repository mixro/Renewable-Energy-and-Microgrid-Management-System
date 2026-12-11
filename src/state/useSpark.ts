import { useMemo } from 'react';
import type { HistoryPoint } from '@/sim/types';
import { useSim } from './SimulationContext';

/** Last N history samples of one metric, for KPI sparklines (default 6 h). */
export function useSpark(pick: (h: HistoryPoint) => number, n = 72): number[] {
  const { history } = useSim();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => history.slice(-n).map(pick), [history, n]);
}
