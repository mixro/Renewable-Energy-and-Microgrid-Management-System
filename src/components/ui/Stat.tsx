import type { CSSProperties, ReactNode } from 'react';

interface StatProps {
  label: string;
  value: ReactNode;
  unit?: string;
  foot?: ReactNode;
  icon?: ReactNode;
  color?: string;
}

/** Hero-number tile: label, big tabular value, contextual footnote. */
export function Stat({ label, value, unit, foot, icon, color }: StatProps) {
  return (
    <div className="card stat" style={{ '--stat-color': color } as CSSProperties}>
      <div className="stat-label">
        {icon}
        {label}
      </div>
      <div className="stat-value">
        {value}
        {unit && <span className="unit">{unit}</span>}
      </div>
      {foot && <div className="stat-foot">{foot}</div>}
    </div>
  );
}
