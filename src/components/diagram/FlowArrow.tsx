/**
 * Direction-of-power arrowhead for vertical conductors.
 * `down` = power flowing towards larger y (e.g. source → bus, bus → load).
 */
export function FlowArrow({ x, y, down, color, power }: { x: number; y: number; down: boolean; color: string; power: number }) {
  const s = 0.85 + Math.min(0.5, Math.abs(power) / 1200);
  return (
    <g className="flow-arrow" transform={`translate(${x},${y}) scale(${s.toFixed(2)}) rotate(${down ? 0 : 180})`} aria-hidden="true">
      <circle r={9.5} fill="var(--bg-1)" stroke={color} strokeWidth={1.6} />
      <path d="M-5,-3.5 L5,-3.5 L0,4.5 Z" fill={color} />
    </g>
  );
}

/** Flow animation speed in a few fixed steps, so live power changes don't restart the CSS animation every tick. */
export function flowDuration(powerKW: number): number {
  const p = Math.abs(powerKW);
  return p < 100 ? 2.4 : p < 300 ? 1.6 : p < 600 ? 1.0 : 0.6;
}
