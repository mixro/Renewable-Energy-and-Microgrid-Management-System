import { SITE } from './config';

export const DAY = 86400;

export const hourOfDay = (t: number) => ((t % DAY) + DAY) % DAY / 3600;
export const dayIndex = (t: number) => Math.floor(t / DAY);
export const dayOfYear = (t: number) => ((SITE.startDayOfYear - 1 + dayIndex(t)) % 365) + 1;

export function formatClock(t: number, withSeconds = false): string {
  const s = ((Math.floor(t) % DAY) + DAY) % DAY;
  const hh = String(Math.floor(s / 3600)).padStart(2, '0');
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return withSeconds ? `${hh}:${mm}:${ss}` : `${hh}:${mm}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function formatDate(t: number): string {
  let d = dayOfYear(t);
  let m = 0;
  while (d > MONTH_DAYS[m]) {
    d -= MONTH_DAYS[m];
    m = (m + 1) % 12;
  }
  return `${d} ${MONTHS[m]} · Day ${dayIndex(t) + 1}`;
}

export function formatDuration(s: number): string {
  if (s < 60) return `${Math.round(s)} s`;
  if (s < 3600) return `${Math.round(s / 60)} min`;
  const h = Math.floor(s / 3600);
  const m = Math.round((s % 3600) / 60);
  return m ? `${h} h ${m} min` : `${h} h`;
}
