/** Source colours (mirror the CSS custom properties for use in SVG/charts). */
export const SOURCE_COLORS = {
  pv: 'var(--c-pv)',
  wind: 'var(--c-wind)',
  battery: 'var(--c-battery)',
  diesel: 'var(--c-diesel)',
  grid: 'var(--c-grid)',
  load: 'var(--c-load)',
} as const;

export type SourceKey = keyof typeof SOURCE_COLORS;

export const SOURCE_LABELS: Record<SourceKey, string> = {
  pv: 'Solar PV',
  wind: 'Wind',
  battery: 'Battery',
  diesel: 'Diesel',
  grid: 'Grid',
  load: 'Load',
};

export const CHART = {
  grid: 'var(--chart-grid)',
  axis: 'var(--chart-axis)',
  text: 'var(--chart-text)',
} as const;
