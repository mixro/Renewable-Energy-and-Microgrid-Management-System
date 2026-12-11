import type { LoadProfile } from '../types';

/** Normalised (peak ≈ 1) daily load shapes per customer class, by hour. */
const PROFILES: Record<LoadProfile, number[]> = {
  residential: [0.35, 0.3, 0.28, 0.28, 0.3, 0.42, 0.62, 0.7, 0.55, 0.45, 0.42, 0.44, 0.48, 0.45, 0.42, 0.45, 0.55, 0.78, 0.98, 1.0, 0.92, 0.75, 0.55, 0.42],
  commercial: [0.18, 0.16, 0.16, 0.16, 0.18, 0.22, 0.38, 0.62, 0.85, 0.95, 1.0, 1.0, 0.92, 0.96, 0.98, 0.95, 0.88, 0.75, 0.55, 0.42, 0.32, 0.26, 0.22, 0.2],
  industrial: [0.3, 0.28, 0.28, 0.28, 0.3, 0.45, 0.75, 0.95, 1.0, 1.0, 1.0, 0.95, 0.8, 0.95, 1.0, 1.0, 0.92, 0.7, 0.45, 0.35, 0.32, 0.3, 0.3, 0.3],
  hospital: [0.7, 0.68, 0.66, 0.66, 0.68, 0.72, 0.8, 0.9, 0.97, 1.0, 1.0, 0.98, 0.96, 0.97, 0.98, 0.96, 0.92, 0.9, 0.88, 0.86, 0.82, 0.78, 0.74, 0.72],
  water: [0.85, 0.85, 0.85, 0.85, 0.8, 0.6, 0.5, 0.5, 0.55, 0.65, 0.8, 0.95, 1.0, 1.0, 0.95, 0.8, 0.6, 0.5, 0.5, 0.55, 0.65, 0.75, 0.85, 0.85],
};

/** Smoothly interpolated profile value at a fractional hour. */
export function profileAt(profile: LoadProfile, hour: number): number {
  const p = PROFILES[profile];
  const h0 = Math.floor(hour) % 24;
  const h1 = (h0 + 1) % 24;
  const k = hour - Math.floor(hour);
  const s = k * k * (3 - 2 * k); // smoothstep
  return p[h0] + (p[h1] - p[h0]) * s;
}
