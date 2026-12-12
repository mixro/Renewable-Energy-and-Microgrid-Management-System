import { useRotor } from './useRotor';

/** Small front-view turbine with a rotor that spins at the live rpm (used on the Wind page). */
export function TurbineGlyph({ rpm, size = 64, color = '#00a888' }: { rpm: number; size?: number; color?: string }) {
  const rotor = useRotor<SVGGElement>(rpm, (el, deg) => el.setAttribute('transform', `rotate(${deg.toFixed(2)})`));
  return (
    <svg width={size} height={size} viewBox="-50 -50 100 120" aria-hidden="true">
      <path d="M-4,70 L-1.5,0 L1.5,0 L4,70 Z" fill="var(--text-secondary)" />
      <g ref={rotor}>
        {[0, 120, 240].map((a) => (
          <path key={a} d="M0,0 C3,-8 3,-30 0,-46 C-2.5,-30 -2.5,-8 0,0 Z" fill="var(--text-primary)" transform={`rotate(${a})`} />
        ))}
      </g>
      <circle r={4.5} fill={color} />
    </svg>
  );
}
