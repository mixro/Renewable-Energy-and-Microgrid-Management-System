/** Source colours (mirror the CSS custom properties for use in SVG/charts). */
export const SOURCE_COLORS = {
  pv: '#d28e05',
  wind: '#00a888',
  battery: '#9887ef',
  diesel: '#e76624',
  grid: '#338ced',
  load: '#c9d3e6',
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
  grid: '#1c2843',
  axis: '#5d6d8f',
  text: '#9aa8c3',
} as const;
