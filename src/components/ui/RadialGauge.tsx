interface RadialGaugeProps {
  value: number; // 0..1
  label: string;
  display: string;
  color: string;
  marker?: number; // 0..1 (e.g. reserve)
  size?: number;
}

/** 270° arc gauge with an optional threshold marker. */
export function RadialGauge({ value, label, display, color, marker, size = 200 }: RadialGaugeProps) {
  const r = 80;
  const c = 2 * Math.PI * r;
  const arc = 0.75 * c;
  const v = Math.max(0, Math.min(1, value));
  const angle = (m: number) => ((135 + 270 * m) * Math.PI) / 180;
  return (
    <svg viewBox="0 0 200 190" width={size} height={(size * 190) / 200} role="img" aria-label={`${label} ${display}`}>
      <g transform="translate(100,100)">
        <circle r={r} fill="none" stroke="var(--surface-3)" strokeWidth={14} strokeDasharray={`${arc} ${c}`} transform="rotate(135)" strokeLinecap="round" />
        <circle
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={14}
          strokeDasharray={`${arc * v} ${c}`}
          transform="rotate(135)"
          strokeLinecap="round"
          style={{ transition: 'stroke-dasharray 0.5s cubic-bezier(.2,.7,.2,1)' }}
        />
        {marker !== undefined && (
          <line
            x1={Math.cos(angle(marker)) * (r - 12)}
            y1={Math.sin(angle(marker)) * (r - 12)}
            x2={Math.cos(angle(marker)) * (r + 12)}
            y2={Math.sin(angle(marker)) * (r + 12)}
            stroke="var(--st-warn)"
            strokeWidth={3}
            strokeLinecap="round"
          />
        )}
        <text textAnchor="middle" y={8} fill="var(--text-primary)" fontFamily="var(--font-mono)" fontSize={34} fontWeight={600}>
          {display}
        </text>
        <text textAnchor="middle" y={32} fill="var(--text-secondary)" fontSize={12} fontWeight={600} letterSpacing="0.08em">
          {label.toUpperCase()}
        </text>
      </g>
    </svg>
  );
}
