import { Lightbulb } from 'lucide-react';
import { useRef, type ReactNode } from 'react';
import { useTicker } from '@/components/flow/ticker';
import { Card } from '@/components/ui/Card';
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
  const st = useRef({ ph: 0, amp });
  const p = useRef({ x, y, w, amp, cycles, speed, offset });
  p.current = { x, y, w, amp, cycles, speed, offset };
  useTicker((dt) => {
    const q = p.current;
    st.current.ph = (st.current.ph + dt * q.speed * 2 * Math.PI) % (2 * Math.PI);
    st.current.amp += (q.amp - st.current.amp) * Math.min(1, dt * 4);
    ref.current?.setAttribute('d', wavePath(q.x, q.y, q.w, st.current.amp, q.cycles, st.current.ph + q.offset));
  });
  return <path ref={ref} d={wavePath(x, y, w, amp, cycles, offset)} fill="none" stroke={color} strokeWidth={width} strokeLinejoin="round" />;
}

/** Dots that travel along straight lanes; `rate` is the speed in units per second, its sign the direction. */
export function Stream({ from, to, count, rate, color, r = 3, lanes = [0], label }: { from: [number, number]; to: [number, number]; count: number; rate: number; color: string; r?: number; lanes?: number[]; label?: string }) {
  const g = useRef<SVGGElement>(null);
  const pos = useRef(0);
  const p = useRef({ from, to, rate });
  p.current = { from, to, rate };
  const len = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
  const at = (k: number) => {
    const u = ((k % 1) + 1) % 1;
    return [from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u, Math.min(1, Math.min(u, 1 - u) * 8)] as const;
  };
  useTicker((dt) => {
    pos.current = (pos.current + (dt * p.current.rate) / len) % 1;
    const kids = g.current?.children;
    if (!kids) return;
    for (let i = 0; i < kids.length; i++) {
      const [x, y, o] = at(pos.current + Number((kids[i] as SVGElement).dataset.k));
      const lane = Number((kids[i] as SVGElement).dataset.lane);
      const nx = -(p.current.to[1] - p.current.from[1]) / len;
      const ny = (p.current.to[0] - p.current.from[0]) / len;
      kids[i].setAttribute('transform', `translate(${(x + nx * lane).toFixed(1)},${(y + ny * lane).toFixed(1)})`);
      kids[i].setAttribute('opacity', o.toFixed(2));
    }
  });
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
