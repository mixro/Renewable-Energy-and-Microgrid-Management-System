import { useMemo } from 'react';
import { Legend, TimeChart } from '@/components/charts/TimeChart';
import type { HistoryPoint } from '@/sim/types';
import { SOURCE_COLORS } from '@/utils/colors';

/** Stacked supply (separate positive / negative stacks avoid d3's zero-value baseline jumps) above zero, storage charging & export below zero, demand as a line. */
export function PowerBalanceChart({ history, height = 280 }: { history: HistoryPoint[]; height?: number }) {
  const data = useMemo(
    () =>
      history.map((h) => ({
        t: h.t,
        pv: h.pv,
        wind: h.wind,
        battOut: Math.max(0, h.battery),
        diesel: h.diesel,
        gridIn: Math.max(0, h.grid),
        battIn: -Math.max(0, -h.battery),
        gridOut: -Math.max(0, -h.grid),
        load: h.load,
      })),
    [history],
  );
  return (
    <div className="stack">
      <Legend
        items={[
          { label: 'Solar PV', color: SOURCE_COLORS.pv },
          { label: 'Wind', color: SOURCE_COLORS.wind },
          { label: 'Battery', color: SOURCE_COLORS.battery },
          { label: 'Diesel', color: SOURCE_COLORS.diesel },
          { label: 'Grid', color: SOURCE_COLORS.grid },
          { label: 'Load served', color: SOURCE_COLORS.load, line: true },
        ]}
      />
      <TimeChart
        data={data}
        height={height}
        unit="kW"
        refLines={[{ y: 0 }]}
        series={[
          { key: 'pv', label: 'Solar PV', color: SOURCE_COLORS.pv, type: 'area', stackId: 's', fillOpacity: 0.55 },
          { key: 'wind', label: 'Wind', color: SOURCE_COLORS.wind, type: 'area', stackId: 's', fillOpacity: 0.55 },
          { key: 'battOut', label: 'Battery discharge', color: SOURCE_COLORS.battery, type: 'area', stackId: 's', fillOpacity: 0.55 },
          { key: 'diesel', label: 'Diesel', color: SOURCE_COLORS.diesel, type: 'area', stackId: 's', fillOpacity: 0.55 },
          { key: 'gridIn', label: 'Grid import', color: SOURCE_COLORS.grid, type: 'area', stackId: 's', fillOpacity: 0.55 },
          { key: 'battIn', label: 'Battery charge', color: SOURCE_COLORS.battery, type: 'area', stackId: 'neg', fillOpacity: 0.25 },
          { key: 'gridOut', label: 'Grid export', color: SOURCE_COLORS.grid, type: 'area', stackId: 'neg', fillOpacity: 0.25 },
          { key: 'load', label: 'Load served', color: SOURCE_COLORS.load, type: 'line', width: 2 },
        ]}
      />
    </div>
  );
}
