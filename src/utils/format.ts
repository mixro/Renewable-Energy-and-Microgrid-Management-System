export const fmt = (v: number, digits = 0) =>
  Number.isFinite(v)
    ? // avoid “-0” for tiny negative values
      (Math.abs(v) < 0.5 / 10 ** digits ? 0 : v).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
    : '–';

export const kw = (v: number, digits = 0) => `${fmt(v, digits)} kW`;

/** Auto-scale energy: kWh → MWh */
export function energy(kwh: number): { value: string; unit: string } {
  if (Math.abs(kwh) >= 10000) return { value: fmt(kwh / 1000, 2), unit: 'MWh' };
  return { value: fmt(kwh, 0), unit: 'kWh' };
}

export const pct = (v: number, digits = 0) => `${fmt(v * 100, digits)} %`;

export const money = (v: number) =>
  `${v < 0 ? '−' : ''}$${Math.abs(v).toLocaleString('en-US', { maximumFractionDigits: 0 })}`;

/** Seconds as m:ss */
export const clock = (seconds: number) => {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
