import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { CHART } from '@/utils/colors';
import './plot.css';

/*
 * Small SVG plotting kit. The live pages redraw their charts several times per
 * second next to moving pictures, so a redraw has to be cheap: one path per
 * series and a handful of text elements, without a layout pass.
 */

export interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Width of an element, kept up to date. */
export function useWidth() {
  const [width, setWidth] = useState(0);
  const observer = useRef<ResizeObserver>(undefined);
  const ref = useCallback((el: HTMLDivElement | null) => {
    observer.current?.disconnect();
    if (!el) return;
    setWidth(el.clientWidth);
    observer.current = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.current.observe(el);
  }, []);
  return [ref, width] as const;
}

function niceStep(span: number, count: number): number {
  const raw = span / Math.max(1, count);
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const r = raw / mag;
  return (r <= 1 ? 1 : r <= 2 ? 2 : r <= 2.5 ? 2.5 : r <= 5 ? 5 : 10) * mag;
}

function multiples(from: number, to: number, step: number): number[] {
  const out: number[] = [];
  for (let k = Math.ceil(from / step - 1e-9); k * step <= to + step * 1e-9; k++) out.push(Number((k * step).toPrecision(12)));
  return out;
}

export const ticksIn = (min: number, max: number, count: number) => (max > min ? multiples(min, max, niceStep(max - min, count)) : [min]);

/** Widen a range to round numbers. */
export function niceRange(min: number, max: number, count = 4): [number, number] {
  if (!(max > min)) return min === 0 ? [0, 1] : [Math.min(0, min), Math.max(0, max)];
  const step = niceStep(max - min, count);
  return [Math.floor(min / step + 1e-9) * step, Math.ceil(max / step - 1e-9) * step];
}

const CLOCK_STEPS = [300, 900, 1800, 3600, 7200, 10800, 14400, 21600, 43200, 86400];
/** Ticks for sim-seconds on round clock times, or plain round numbers for short counters. */
export function timeTicks(min: number, max: number, count: number): number[] {
  if (max - min < 1800) return ticksIn(min, max, count);
  const step = CLOCK_STEPS.find((s) => (max - min) / s <= count) ?? Math.ceil((max - min) / count / 86400) * 86400;
  return multiples(min, max, step);
}

export type Point = [number, number];
const line = (p: Point[]) => p.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');
export const linePath = line;
/** Closed band between an upper and a lower edge with the same x values. */
export const bandPath = (upper: Point[], lower: Point[]) => (upper.length ? `${line(upper)}${line([...lower].reverse()).replace('M', 'L')}Z` : '');

/** Position of the value nearest to `x` in an ascending list. */
export function nearest(xs: number[], x: number): number {
  let lo = 0;
  let hi = xs.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (xs[mid] < x) lo = mid;
    else hi = mid;
  }
  return x - xs[lo] < xs[hi] - x ? lo : hi;
}

interface PlotProps {
  label: string;
  width: number;
  height: number;
  box: Box;
  xTicks: { at: number; text: string }[];
  yTicks: { at: number; text: string }[];
  xTitle?: string;
  yTitle?: string;
  children: ReactNode;
  /** Pixel position of the pointer inside the plot, or null when it leaves */
  onHover: (x: number | null) => void;
  /** Crosshair position and tooltip */
  hover: { x: number; tip: ReactNode } | null;
}

/** Axes, grid lines, crosshair and tooltip around the marks of a chart. */
export function Plot({ label, width, height, box, xTicks, yTicks, xTitle, yTitle, children, onHover, hover }: PlotProps) {
  const tip = useRef<HTMLDivElement>(null);
  const [tipW, setTipW] = useState(170);
  useEffect(() => {
    if (tip.current && tip.current.offsetWidth !== tipW) setTipW(tip.current.offsetWidth);
  });
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const x = e.clientX - e.currentTarget.getBoundingClientRect().left;
    onHover(x >= box.left && x <= box.right ? x : null);
  };
  const flip = hover && hover.x + 14 + tipW > width;
  return (
    <>
      <svg width={width} height={height} className="plot" role="img" aria-label={label} onPointerMove={move} onPointerDown={move} onPointerLeave={() => onHover(null)}>
        {yTicks.map((t) => (
          <g key={t.text + t.at}>
            <line x1={box.left} x2={box.right} y1={t.at} y2={t.at} stroke={CHART.grid} />
            <text x={box.left - 8} y={t.at + 4} textAnchor="end">
              {t.text}
            </text>
          </g>
        ))}
        <line x1={box.left} x2={box.right} y1={box.bottom} y2={box.bottom} stroke={CHART.grid} />
        {xTicks.map((t) => (
          <text key={t.text + t.at} x={Math.min(t.at, box.right - 12)} y={box.bottom + 17} textAnchor="middle">
            {t.text}
          </text>
        ))}
        {xTitle && (
          <text x={(box.left + box.right) / 2} y={height - 4} textAnchor="middle">
            {xTitle}
          </text>
        )}
        {yTitle && (
          <text transform={`translate(12,${(box.top + box.bottom) / 2}) rotate(-90)`} textAnchor="middle">
            {yTitle}
          </text>
        )}
        {children}
        {hover && <line x1={hover.x} x2={hover.x} y1={box.top} y2={box.bottom} stroke="var(--st-idle)" strokeDasharray="3 3" pointerEvents="none" />}
      </svg>
      {hover && (
        <div ref={tip} className="tt plot-tip" style={{ left: Math.max(0, flip ? hover.x - 14 - tipW : hover.x + 14), top: box.top }}>
          {hover.tip}
        </div>
      )}
    </>
  );
}
