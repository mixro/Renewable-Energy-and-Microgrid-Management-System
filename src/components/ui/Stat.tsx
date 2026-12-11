import type { CSSProperties, ReactNode } from 'react';
import { Sparkline } from './Sparkline';

interface StatProps {
  label: string;
  value: ReactNode;
  unit?: string;
  foot?: ReactNode;
  icon?: ReactNode;
  color?: string;
  /** Recent values for an inline trend line */
  spark?: number[];
  sparkRange?: [number, number];
}

/** Hero-number tile: label, big tabular value, optional trend, contextual footnote. */
export function Stat({ label, value, unit, foot, icon, color, spark, sparkRange }: StatProps) {
  return (
    <div className="card stat" style={{ '--stat-color': color } as CSSProperties}>
      <div className="stat-label">
        {icon && <span className="stat-icon">{icon}</span>}
        {label}
      </div>
      <div className="stat-value">
        {value}
        {unit && <span className="unit">{unit}</span>}
      </div>
      {spark && spark.length > 1 && (
        <div className="stat-spark">
          <Sparkline values={spark} color={color?.startsWith('var(') ? '#3fa7f5' : (color ?? '#3fa7f5')} min={sparkRange?.[0]} max={sparkRange?.[1]} />
        </div>
      )}
      {foot && <div className="stat-foot">{foot}</div>}
    </div>
  );
}
