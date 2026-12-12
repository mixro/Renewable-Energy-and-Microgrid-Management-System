import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatClock } from '@/sim/time';
import { CHART } from '@/utils/colors';
import { fmt } from '@/utils/format';

export interface Series {
  key: string;
  label: string;
  color: string;
  type?: 'area' | 'line';
  stackId?: string;
  dashed?: boolean;
  width?: number;
  fillOpacity?: number;
  /** For band areas: [lowKey, highKey] encoded as an array value */
  hideInTooltip?: boolean;
}

type DomainEnd = number | 'auto' | 'dataMin' | 'dataMax' | ((v: number) => number);

interface TimeChartProps<T extends { t: number }> {
  data: T[];
  series: Series[];
  height?: number;
  unit?: string;
  digits?: number;
  yDomain?: [DomainEnd, DomainEnd];
  yTickDigits?: number;
  refLines?: { y: number; label?: string; color?: string }[];
  refX?: { x: number; label?: string }[];
  shade?: { x1: number; x2: number; color: string; label?: string }[];
  xFormatter?: (t: number) => string;
  syncId?: string;
  stackOffset?: 'sign' | 'none';
}

interface TipPayload {
  dataKey?: string | number;
  value?: number | number[];
  color?: string;
}

function ChartTooltip({
  active,
  payload,
  label,
  series,
  unit,
  digits,
  xFormatter,
}: {
  active?: boolean;
  payload?: TipPayload[];
  label?: number;
  series: Series[];
  unit?: string;
  digits: number;
  xFormatter: (t: number) => string;
}) {
  if (!active || !payload?.length || label === undefined) return null;
  return (
    <div className="tt">
      <div className="tt-title">{xFormatter(label)}</div>
      {series
        .filter((s) => !s.hideInTooltip)
        .map((s) => {
          const p = payload.find((x) => x.dataKey === s.key);
          if (!p || p.value === undefined || p.value === null) return null;
          const v = Array.isArray(p.value) ? `${fmt(p.value[0], digits)}–${fmt(p.value[1], digits)}` : fmt(p.value, digits);
          return (
            <div className="tt-row" key={s.key}>
              <span className="k">
                <span className="legend-swatch" style={{ background: s.color }} />
                {s.label}
              </span>
              <span className="v">
                {v}
                {unit ? ` ${unit}` : ''}
              </span>
            </div>
          );
        })}
    </div>
  );
}

/** Time-series chart used across the twin: thin lines, stacked areas, crosshair tooltip. */
export function TimeChart<T extends { t: number }>({
  data,
  series,
  height = 260,
  unit,
  digits = 0,
  yDomain = ['auto', 'auto'],
  refLines = [],
  refX = [],
  shade = [],
  xFormatter = (t) => formatClock(t),
  syncId,
  stackOffset = 'none',
  yTickDigits,
}: TimeChartProps<T>) {
  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer>
        <ComposedChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }} syncId={syncId} stackOffset={stackOffset}>
          <CartesianGrid stroke={CHART.grid} strokeDasharray="0" vertical={false} />
          <XAxis
            dataKey="t"
            type="number"
            domain={['dataMin', 'dataMax']}
            tickFormatter={xFormatter}
            stroke={CHART.axis}
            tick={{ fill: CHART.text, fontSize: 11 }}
            tickLine={false}
            axisLine={{ stroke: CHART.grid }}
            minTickGap={48}
            scale="time"
          />
          <YAxis
            domain={yDomain}
            stroke={CHART.axis}
            tick={{ fill: CHART.text, fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            width={52}
            tickFormatter={(v: number) => fmt(v, yTickDigits ?? (Math.abs(v) < 10 && digits > 0 ? digits : 0))}
            unit={unit && unit.length <= 2 ? unit : undefined}
          />
          {shade.map((s, i) => (
            <ReferenceArea key={i} x1={s.x1} x2={s.x2} fill={s.color} fillOpacity={0.12} stroke="none" ifOverflow="hidden" />
          ))}
          {refLines.map((r, i) => (
            <ReferenceLine
              key={i}
              y={r.y}
              stroke={r.color ?? CHART.axis}
              strokeDasharray="4 4"
              label={r.label ? { value: r.label, fill: CHART.text, fontSize: 10, position: 'insideTopRight' } : undefined}
            />
          ))}
          {refX.map((r, i) => (
            <ReferenceLine
              key={`x${i}`}
              x={r.x}
              stroke="var(--st-idle)"
              strokeDasharray="3 3"
              label={r.label ? { value: r.label, fill: CHART.text, fontSize: 10, position: 'insideTopLeft' } : undefined}
            />
          ))}
          <Tooltip
            cursor={{ stroke: 'var(--st-idle)', strokeWidth: 1, strokeDasharray: '3 3' }}
            content={(p) => (
              <ChartTooltip
                active={p.active}
                payload={p.payload as unknown as TipPayload[]}
                label={p.label as number}
                series={series}
                unit={unit}
                digits={digits}
                xFormatter={xFormatter}
              />
            )}
            isAnimationActive={false}
          />
          {series.map((s) =>
            s.type === 'area' ? (
              <Area
                key={s.key}
                dataKey={s.key}
                name={s.label}
                stackId={s.stackId}
                type="monotone"
                stroke={s.color}
                strokeWidth={s.width ?? 1.5}
                fill={s.color}
                fillOpacity={s.fillOpacity ?? 0.28}
                isAnimationActive={false}
                connectNulls
                dot={false}
                activeDot={{ r: 4, stroke: 'var(--surface-1)', strokeWidth: 2 }}
              />
            ) : (
              <Line
                key={s.key}
                dataKey={s.key}
                name={s.label}
                type="monotone"
                stroke={s.color}
                strokeWidth={s.width ?? 2}
                strokeDasharray={s.dashed ? '5 4' : undefined}
                isAnimationActive={false}
                connectNulls
                dot={false}
                activeDot={{ r: 4, stroke: 'var(--surface-1)', strokeWidth: 2 }}
              />
            ),
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

export function Legend({ items }: { items: { label: string; color: string; line?: boolean; dashed?: boolean }[] }) {
  return (
    <div className="legend">
      {items.map((i) => (
        <span className="legend-item" key={i.label}>
          {i.line ? (
            <span
              className="legend-line"
              style={{
                background: i.dashed ? `repeating-linear-gradient(90deg, ${i.color} 0 4px, transparent 4px 7px)` : i.color,
              }}
            />
          ) : (
            <span className="legend-swatch" style={{ background: i.color }} />
          )}
          {i.label}
        </span>
      ))}
    </div>
  );
}
