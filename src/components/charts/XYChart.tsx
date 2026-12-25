import { useState } from 'react';
import { fmt } from '@/utils/format';
import { Plot, linePath, nearest, niceRange, ticksIn, useWidth } from './plot';

interface XYChartProps {
  data: { x: number; y: number }[];
  color: string;
  xLabel: string;
  yLabel: string;
  xUnit?: string;
  yUnit?: string;
  points?: { x: number; y: number; label: string; color?: string }[];
  height?: number;
  yDigits?: number;
  xDigits?: number;
  yDomain?: [number, number];
}

/** Characteristic-curve chart (power curve, efficiency curve) with live operating points. */
export function XYChart({ data, color, xLabel, yLabel, xUnit = '', yUnit = '', points = [], height = 240, yDigits = 0, xDigits = 0, yDomain }: XYChartProps) {
  const [ref, width] = useWidth();
  const [pointer, setPointer] = useState<number | null>(null);
  const box = { left: 52, right: Math.max(60, width - 16), top: 10, bottom: height - 42 };
  const xs = data.map((d) => d.x);
  const ys = [...data, ...points].map((d) => d.y);
  const x0 = xs[0] ?? 0;
  const x1 = Math.max(x0 + 1e-6, xs[xs.length - 1] ?? 1);
  const [y0, y1] = yDomain ?? niceRange(Math.min(...ys), Math.max(...ys));
  const X = (v: number) => box.left + ((v - x0) / (x1 - x0)) * (box.right - box.left);
  const Y = (v: number) => box.bottom - ((v - y0) / (y1 - y0)) * (box.bottom - box.top);
  const near = pointer === null || !data.length ? undefined : data[nearest(xs, x0 + ((pointer - box.left) / (box.right - box.left)) * (x1 - x0))];
  return (
    <div ref={ref} className="plot-wrap" style={{ height }}>
      {width > 0 && (
        <Plot
          label={`Chart: ${yLabel} against ${xLabel}`}
          width={width}
          height={height}
          box={box}
          xTicks={ticksIn(x0, x1, Math.max(2, Math.floor((box.right - box.left) / 70))).map((v) => ({ at: X(v), text: fmt(v, xDigits) }))}
          yTicks={ticksIn(y0, y1, 4).map((v) => ({ at: Y(v), text: fmt(v, yDigits) }))}
          xTitle={xLabel}
          yTitle={yLabel}
          onHover={setPointer}
          hover={
            near
              ? {
                  x: X(near.x),
                  tip: (
                    <>
                      <div className="tt-title">
                        {xLabel}: {fmt(near.x, xDigits || 1)} {xUnit}
                      </div>
                      <div className="tt-row">
                        <span className="k">{yLabel}</span>
                        <span className="v">
                          {fmt(near.y, yDigits || 1)} {yUnit}
                        </span>
                      </div>
                    </>
                  ),
                }
              : null
          }
        >
          <path d={linePath(data.map((d) => [X(d.x), Y(d.y)]))} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" />
          {points
            .filter((p) => p.x >= x0 && p.x <= x1)
            .map((p, i) => {
              // spread the labels, because operating points often lie close together
              const [dx, dy, anchor] = ([[0, -12, 'middle'], [0, 20, 'middle'], [12, 4, 'start']] as const)[i % 3];
              return (
                <g key={p.label} className="plot-point" style={{ transform: `translate(${X(p.x).toFixed(1)}px,${Y(Math.min(y1, Math.max(y0, p.y))).toFixed(1)}px)` }}>
                  <circle r={6} fill={p.color ?? 'var(--text-primary)'} stroke="var(--surface-1)" strokeWidth={2} />
                  <text className="plot-note" x={dx} y={dy} textAnchor={anchor}>
                    {p.label}
                  </text>
                </g>
              );
            })}
        </Plot>
      )}
    </div>
  );
}
