import { useRef } from 'react';
import { useTicker } from './ticker';

const GAP = 15;

/** Speed of the moving marks in user units per second: slow for a trickle, fast near full plant output. */
export const flowSpeed = (powerKW: number) => {
  const p = Math.abs(powerKW);
  return p < 0.5 ? 0 : Math.sign(powerKW) * (14 + 86 * Math.min(1, p / 700));
};

/**
 * Moving marks along a conductor. Positive power runs from the start to the
 * end of `d`. Speed and direction follow the live power without restarts,
 * because the offset is integrated frame by frame.
 */
export function FlowPath({ d, power, color, scale = 1, className = '' }: { d: string; power: number; color: string; scale?: number; className?: string }) {
  const ref = useRef<SVGPathElement>(null);
  const st = useRef({ v: flowSpeed(power), off: 0 });
  const powerRef = useRef(power);
  powerRef.current = power;
  useTicker((dt) => {
    const s = st.current;
    s.v += (flowSpeed(powerRef.current) - s.v) * Math.min(1, dt * 4);
    s.off = (s.off - s.v * scale * dt) % (GAP * scale * 60);
    ref.current?.setAttribute('stroke-dashoffset', s.off.toFixed(2));
  }, ref);
  const p = Math.abs(power);
  if (p < 0.5) return null;
  const w = (2.6 + 2.6 * Math.min(1, p / 600)) * scale;
  return (
    <path
      ref={ref}
      d={d}
      className={`flow-path ${className}`}
      fill="none"
      stroke={color}
      strokeWidth={w}
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeDasharray={`${3 * scale} ${(GAP - 3) * scale}`}
    />
  );
}
