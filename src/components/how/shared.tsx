import { Lightbulb } from 'lucide-react';
import { Children, isValidElement, useRef, type ReactNode } from 'react';
import { useTicker } from '@/components/flow/ticker';
import { Card } from '@/components/ui/Card';
import { useNarrow } from '@/components/ui/useNarrow';
import './how.css';

/** Card with a moving picture and numbered captions that explain it. */
export function HowCard({ title, steps, children }: { title: string; steps: { h: string; t: ReactNode }[]; children: ReactNode }) {
  return (
    <Card title={title} icon={<Lightbulb size={16} />} className="how">
      <div className="how-pic">{children}</div>
      <ol className="how-steps" style={{ ['--n' as string]: steps.length }}>
        {steps.map((s) => (
          <li key={s.h}>
            <strong>{s.h}</strong>
            <span>{s.t}</span>
          </li>
        ))}
      </ol>
    </Card>
  );
}

/** Marks where a picture is folded into two rows on a phone. */
export const Fold = () => null;

/**
 * A wide picture. On a phone the part after `<Fold />` moves below the first part,
 * so everything is readable without swiping. `left` and `right` are the parts' [x, width].
 */
export function HowPicture({ label, left, right, children }: { label: string; left: [number, number]; right: [number, number]; children: ReactNode }) {
  const narrow = useNarrow();
  const all = Children.toArray(children);
  const at = all.findIndex((c) => isValidElement(c) && c.type === Fold);
  const w = Math.max(left[1], right[1]);
  const place = ([x, width]: [number, number], y: number) => (narrow ? `translate(${(w - width) / 2 - x},${y})` : undefined);
  return (
    <svg viewBox={narrow ? `0 0 ${w} 472` : '0 0 860 230'} role="img" aria-label={label}>
      <g transform={place(left, 0)}>{all.slice(0, at)}</g>
      <g transform={place(right, 240)}>{all.slice(at + 1)}</g>
    </svg>
  );
}

export function wavePath(x: number, y: number, w: number, amp: number, cycles: number, phase: number, square = false): string {
  const n = Math.max(24, Math.round(w / 3));
  let d = '';
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    const v = Math.sin(k * cycles * 2 * Math.PI - phase);
    d += `${i ? 'L' : 'M'}${(x + k * w).toFixed(1)},${(y - amp * (square ? Math.sign(v) : v)).toFixed(1)}`;
  }
  return d;
}

/** A travelling sine wave. `speed` is in cycles per second on screen, not the real 50 Hz. */
export function Wave({ x, y, w, amp, cycles, speed, color, offset = 0, width = 2.4 }: { x: number; y: number; w: number; amp: number; cycles: number; speed: number; color: string; offset?: number; width?: number }) {
  const ref = useRef<SVGPathElement>(null);
  const st = useRef({ ph: 0, amp, cycles, speed });
  const p = useRef({ x, y, w, amp, cycles, speed, offset });
  p.current = { x, y, w, amp, cycles, speed, offset };
  useTicker((dt) => {
    const q = p.current;
    const c = st.current;
    const k = Math.min(1, dt * 4);
    c.amp += (q.amp - c.amp) * k;
    c.cycles += (q.cycles - c.cycles) * k;
    c.speed += (q.speed - c.speed) * k;
    c.ph = (c.ph + dt * c.speed * 2 * Math.PI) % (2 * Math.PI);
    ref.current?.setAttribute('d', wavePath(q.x, q.y, q.w, c.amp, c.cycles, c.ph + q.offset));
  }, ref);
  return <path ref={ref} d={wavePath(x, y, w, amp, cycles, offset)} fill="none" stroke={color} strokeWidth={width} strokeLinejoin="round" />;
}

/** Dots that travel along straight lanes; `rate` is the speed in units per second, its sign the direction. */
export function Stream({ from, to, count, rate, color, r = 3, lanes = [0], label }: { from: [number, number]; to: [number, number]; count: number; rate: number; color: string; r?: number; lanes?: number[]; label?: string }) {
  const g = useRef<SVGGElement>(null);
  const pos = useRef(0);
  const speed = useRef(rate);
  const p = useRef({ from, to, rate });
  p.current = { from, to, rate };
  const len = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
  const at = (k: number) => {
    const u = ((k % 1) + 1) % 1;
    return [from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u, Math.min(1, Math.min(u, 1 - u) * 8)] as const;
  };
  useTicker((dt) => {
    speed.current += (p.current.rate - speed.current) * Math.min(1, dt * 4);
    pos.current = (pos.current + (dt * speed.current) / len) % 1;
    const kids = g.current?.children;
    if (!kids) return;
    for (let i = 0; i < kids.length; i++) {
      const [x, y, o] = at(pos.current + Number((kids[i] as SVGElement).dataset.k));
      const lane = Number((kids[i] as SVGElement).dataset.lane);
      const nx = -(p.current.to[1] - p.current.from[1]) / len;
      const ny = (p.current.to[0] - p.current.from[0]) / len;
      kids[i].setAttribute('transform', `translate(${(x + nx * lane).toFixed(2)},${(y + ny * lane).toFixed(2)})`);
      kids[i].setAttribute('opacity', o.toFixed(2));
    }
  }, g);
  if (Math.abs(rate) < 0.01) return null;
  const nx = -(to[1] - from[1]) / len;
  const ny = (to[0] - from[0]) / len;
  return (
    <g ref={g}>
      {lanes.flatMap((lane, li) =>
        Array.from({ length: count }, (_, i) => {
          const k = (i + (li * 0.37) % 1) / count;
          const [x, y] = at(k);
          return (
            <g key={`${li}-${i}`} data-k={k} data-lane={lane} transform={`translate(${x + nx * lane},${y + ny * lane})`}>
              <circle r={r} fill={color} />
              {label && (
                <text textAnchor="middle" y={r * 0.42} fontSize={r * 1.25} fontWeight={700} fill="var(--bg-1)">
                  {label}
                </text>
              )}
            </g>
          );
        }),
      )}
    </g>
  );
}
