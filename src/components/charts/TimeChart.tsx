import { useId, useMemo, useState } from 'react';
import { formatClock } from '@/sim/time';
import { CHART } from '@/utils/colors';
import { fmt } from '@/utils/format';
import { Plot, bandPath, linePath, nearest, niceRange, ticksIn, timeTicks, useWidth, type Point } from './plot';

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
}

type Row = Record<string, unknown>;
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const pair = (v: unknown): [number, number] | null => (Array.isArray(v) && num(v[0]) !== null && num(v[1]) !== null ? [v[0], v[1]] : null);

interface Mark {
  x: number;
  lo: number;
  hi: number;
}

/** Turn every series into marks with a lower and an upper value, with stacks resolved. */
function marksOf(rows: Row[], series: Series[]): Mark[][] {
  const stacks = new Map<string, Float64Array>();
  return series.map((s) => {
    const base = s.stackId ? (stacks.get(s.stackId) ?? new Float64Array(rows.length)) : null;
    if (s.stackId && base) stacks.set(s.stackId, base);
    const out: Mark[] = [];
    rows.forEach((r, i) => {
      const x = r.t as number;
      const band = pair(r[s.key]);
      const v = num(r[s.key]);
      if (band) out.push({ x, lo: band[0], hi: band[1] });
      else if (v !== null) {
        const from = base ? base[i] : 0;
        if (base) base[i] += v;
        out.push({ x, lo: from, hi: from + v });
      }
    });
    return out;
  });
}

const end = (e: DomainEnd, value: number, nice: number) => (typeof e === 'number' ? e : typeof e === 'function' ? e(value) : e === 'auto' ? nice : value);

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
  yTickDigits,
}: TimeChartProps<T>) {
  const [ref, width] = useWidth();
  const [pointer, setPointer] = useState<number | null>(null);
  const clip = useId();
  // callers pass new but equal lists on every simulation step: compare by content
  const look = JSON.stringify(series);
  const marks = useMemo(() => marksOf(data as unknown as Row[], JSON.parse(look) as Series[]), [data, look]);

  const box = { left: 52, right: Math.max(60, width - 12), top: 8, bottom: height - 28 };
  const x0 = data[0]?.t ?? 0;
  const x1 = Math.max(x0 + 1, data[data.length - 1]?.t ?? 1);
  let lo = Infinity;
  let hi = -Infinity;
  marks.forEach((m, k) => {
    const area = series[k]?.type === 'area';
    for (const v of m) {
      lo = Math.min(lo, area ? v.lo : v.hi, v.hi);
      hi = Math.max(hi, v.hi, area ? v.lo : v.hi);
    }
  });
  if (lo > hi) [lo, hi] = [0, 1];
  const [niceLo, niceHi] = niceRange(lo, hi);
  const y0 = end(yDomain[0], lo, niceLo);
  const y1 = Math.max(y0 + 1e-6, end(yDomain[1], hi, niceHi));
  const X = (t: number) => box.left + ((t - x0) / (x1 - x0)) * (box.right - box.left);
  const Y = (v: number) => box.bottom - ((v - y0) / (y1 - y0)) * (box.bottom - box.top);

  const paths = useMemo(
    () =>
      marks.map((m) => {
        const upper = m.map((v): Point => [X(v.x), Y(v.hi)]);
        return { line: linePath(upper), area: bandPath(upper, m.map((v): Point => [X(v.x), Y(v.lo)])) };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [marks, width, height, y0, y1],
  );

  const yText = (v: number) => `${fmt(v, yTickDigits ?? (Math.abs(v) < 10 && digits > 0 ? digits : 0))}${unit && unit.length <= 2 ? unit : ''}`;
  const times = useMemo(() => data.map((d) => d.t), [data]);
  const at = pointer === null || !data.length ? -1 : nearest(times, x0 + ((pointer - box.left) / (box.right - box.left)) * (x1 - x0));
  const row = at >= 0 ? (data[at] as unknown as Row) : null;
  const inside = (v: number) => v >= y0 && v <= y1;

  return (
    <div ref={ref} className="plot-wrap" style={{ height }}>
      {width > 0 && (
        <Plot
          label={`Chart: ${series.map((s) => s.label).join(', ')}`}
          width={width}
          height={height}
          box={box}
          xTicks={timeTicks(x0, x1, Math.max(2, Math.floor((box.right - box.left) / 80))).map((t) => ({ at: X(t), text: xFormatter(t) }))}
          yTicks={ticksIn(y0, y1, 4).map((v) => ({ at: Y(v), text: yText(v) }))}
          onHover={setPointer}
          hover={
            row && {
              x: X(times[at]),
              tip: (
                <>
                  <div className="tt-title">{xFormatter(times[at])}</div>
                  {series.map((s) => {
                    const band = pair(row[s.key]);
                    const v = num(row[s.key]);
                    if (s.hideInTooltip || (!band && v === null)) return null;
                    return (
                      <div className="tt-row" key={s.key}>
                        <span className="k">
                          <span className="legend-swatch" style={{ background: s.color }} />
                          {s.label}
                        </span>
                        <span className="v">
                          {band ? `${fmt(band[0], digits)}–${fmt(band[1], digits)}` : fmt(v ?? 0, digits)}
                          {unit ? ` ${unit}` : ''}
                        </span>
                      </div>
                    );
                  })}
                </>
              ),
            }
          }
        >
          <clipPath id={clip}>
            <rect x={box.left} y={box.top - 1} width={box.right - box.left} height={box.bottom - box.top + 2} />
          </clipPath>
          <g clipPath={`url(#${clip})`}>
            {shade.map((s, i) => (
              <rect key={i} x={X(s.x1)} width={Math.max(0, X(s.x2) - X(s.x1))} y={box.top} height={box.bottom - box.top} fill={s.color} opacity={0.12} />
            ))}
            {series.map((s, i) => (
              <g key={s.key} fill="none" stroke={s.color} strokeWidth={s.width ?? (s.type === 'area' ? 1.5 : 2)} strokeLinejoin="round">
                {s.type === 'area' && <path d={paths[i]?.area} fill={s.color} fillOpacity={s.fillOpacity ?? 0.28} stroke="none" />}
                {s.width !== 0 && <path d={paths[i]?.line} strokeDasharray={s.dashed ? '5 4' : undefined} />}
              </g>
            ))}
          </g>
          {refLines.filter((r) => inside(r.y)).map((r, i) => (
            <g key={i}>
              <line x1={box.left} x2={box.right} y1={Y(r.y)} y2={Y(r.y)} stroke={r.color ?? CHART.axis} strokeDasharray="4 4" />
              {r.label && (
                <text className="plot-note" x={box.right - 5} y={Y(r.y) + 12} textAnchor="end">
                  {r.label}
                </text>
              )}
            </g>
          ))}
          {refX.filter((r) => r.x >= x0 && r.x <= x1).map((r, i) => (
            <g key={i}>
              <line x1={X(r.x)} x2={X(r.x)} y1={box.top} y2={box.bottom} stroke="var(--st-idle)" strokeDasharray="3 3" />
              {r.label && (
                <text className="plot-note" x={X(r.x) + 5} y={box.top + 11}>
                  {r.label}
                </text>
              )}
            </g>
          ))}
          {row &&
            series.map((s, i) => {
              const m = s.hideInTooltip || pair(row[s.key]) ? undefined : marks[i].find((v) => v.x === times[at]);
              return m && inside(m.hi) ? <circle key={s.key} cx={X(m.x)} cy={Y(m.hi)} r={4} fill={s.color} stroke="var(--surface-1)" strokeWidth={2} pointerEvents="none" /> : null;
            })}
        </Plot>
      )}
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
