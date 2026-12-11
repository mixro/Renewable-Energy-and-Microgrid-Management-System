import { tariffAt } from './config';
import { batteryLimits } from './models/battery';
import { stepInverter } from './models/inverter';
import { profileAt } from './models/load';
import { stepPVArray } from './models/pv';
import { windPowerCurve } from './models/wind';
import { clamp } from './random';
import { dayOfYear, hourOfDay } from './time';
import type { SimState, Weather } from './types';
import { clearSkyGHI, climatologicalCloud, climatologicalTemp, climatologicalWind, cloudAttenuation, solarElevation } from './weather';

export interface ForecastPoint {
  t: number;
  /** hours ahead of issue time */
  lead: number;
  pv: number;
  pvBand: [number, number];
  wind: number;
  windBand: [number, number];
  load: number;
  loadBand: [number, number];
  net: number;
  irradiance: number;
  windSpeed: number;
  soc: number;
  grid: number;
  battery: number;
  curtailed: number;
  diesel: number;
  tariff: number;
}

export interface ForecastSummary {
  pvKWh: [number, number, number];
  windKWh: [number, number, number];
  loadKWh: number;
  renewableFraction: number;
  peakNet: { kw: number; t: number };
  minSoc: { soc: number; t: number };
  importKWh: number;
  exportKWh: number;
  curtailedKWh: number;
  dieselKWh: number;
  cost: number;
}

export interface Forecast {
  issuedAt: number;
  stepS: number;
  points: ForecastPoint[];
  summary24: ForecastSummary;
  advisories: { tone: 'good' | 'warn' | 'info' | 'crit'; title: string; text: string }[];
}

const Z = 1.2816; // P10/P90 z-score

/** AC output of the whole PV fleet for a given irradiance and temperature. */
function pvFleet(s: SimState, irradiance: number, ambientTemp: number): number {
  const w: Weather = { ...s.weather, irradiance, ambientTemp };
  const arrays = s.pvArrays.map((a) => stepPVArray(a, w));
  return s.inverters.reduce((acc, inv) => {
    const dc = arrays.filter((a) => a.inverterId === inv.id).reduce((x, a) => x + a.dcPowerKW, 0);
    return acc + stepInverter(inv, dc, null, ambientTemp, 900).availableKW;
  }, 0);
}

function windFleet(s: SimState, v: number): number {
  return s.turbines.reduce((acc, t) => acc + (t.enabled ? windPowerCurve(Math.max(0, v * (t.id.endsWith('2') ? 0.94 : 1)), t) : 0), 0);
}

/**
 * Probabilistic forecast: physical clear-sky model × cloud attenuation, where
 * the current cloud/wind anomalies decay towards climatology (persistence →
 * climatology blend) and uncertainty grows with lead time. The battery,
 * grid and diesel trajectory is projected with the EMS's own dispatch rules.
 */
export function generateForecast(s: SimState, horizonH = 48, stepS = 900): Forecast {
  const n = Math.round((horizonH * 3600) / stepS);
  const b0 = s.batteries[0];
  let soc = b0.soc;
  const points: ForecastPoint[] = [];
  const gridUp = s.grid.available && !s.overrides.gridOutage;

  for (let k = 1; k <= n; k++) {
    const t = s.t + k * stepS;
    const lead = (k * stepS) / 3600;
    const hour = hourOfDay(t);
    const el = solarElevation(dayOfYear(t), hour);
    const cs = clearSkyGHI(el);

    // cloud: manual override persists ~3 h, otherwise anomaly decays (τ = 2.5 h)
    const persist = Math.exp(-lead / 2.5);
    const clim = climatologicalCloud(hour);
    const now = s.overrides.cloudCover ?? clamp(clim + s.noise.cloud, 0, 1);
    const cloud = clamp(clim + (now - climatologicalCloud(hourOfDay(s.t))) * persist, 0, 1);
    const sigC = 0.05 + 0.2 * Math.sqrt(1 - Math.exp(-lead / 1.5));
    const temp = climatologicalTemp(hour) + s.noise.temp * Math.exp(-lead / 6) - 3 * cloud;

    const ghi = cs * cloudAttenuation(cloud);
    const pv = pvFleet(s, ghi, temp);
    const pvLo = pvFleet(s, cs * cloudAttenuation(clamp(cloud + Z * sigC, 0, 1)), temp);
    const pvHi = pvFleet(s, cs * cloudAttenuation(clamp(cloud - Z * sigC, 0, 1)), temp);

    const wClim = climatologicalWind(hour);
    const vNow = s.overrides.windSpeed ?? Math.max(0, climatologicalWind(hourOfDay(s.t)) + s.noise.wind);
    const v = Math.max(0, wClim + (vNow - climatologicalWind(hourOfDay(s.t))) * Math.exp(-lead / 3));
    const sigW = 0.4 + 2.0 * Math.sqrt(1 - Math.exp(-lead / 2));
    const wind = windFleet(s, v);
    const wa = windFleet(s, Math.max(0, v - Z * sigW));
    const wb = windFleet(s, v + Z * sigW);

    const load = s.feeders.reduce((a, f) => a + f.baseKW * profileAt(f.profile, hour), 0) * s.overrides.loadMultiplier;
    const lErr = 0.03 + 0.05 * Math.min(1, lead / 24);
    const net = load - pv - wind;

    // ── projected dispatch (P50) ───────────────────────────
    const b = { ...b0, soc };
    const lim = batteryLimits(b, stepS);
    const eta = Math.sqrt(b0.roundTripEff);
    const h = stepS / 3600;
    const reserve = gridUp ? s.controls.reserveSoc : b0.socMin;
    const aboveRes = Math.max(0, Math.min(lim.maxDischarge, ((soc - reserve) * b0.capacityKWh * eta) / h));
    let batt = net > 0 ? Math.min(net, aboveRes) : -Math.min(-net, lim.maxCharge);
    if (!b0.enabled) batt = 0;
    const residual = net - batt;
    let grid = 0;
    let diesel = 0;
    let curtailed = 0;
    if (residual > 0) {
      if (gridUp) grid = Math.min(residual, s.grid.importLimitKW);
      diesel = residual - grid;
    } else if (residual < 0) {
      const exp = gridUp && s.controls.exportAllowed ? Math.min(-residual, s.grid.exportLimitKW) : 0;
      grid = -exp;
      curtailed = -residual - exp;
    }
    const dE = batt >= 0 ? -(batt / eta) * h : -batt * eta * h;
    soc = clamp(soc + dE / b0.capacityKWh, 0, 1);

    points.push({
      t,
      lead,
      pv,
      pvBand: [Math.min(pvLo, pv), Math.max(pvHi, pv)],
      wind,
      windBand: [Math.min(wa, wind), Math.max(wb, wind)],
      load,
      loadBand: [load * (1 - Z * lErr), load * (1 + Z * lErr)],
      net,
      irradiance: ghi,
      windSpeed: v,
      soc: soc * 100,
      grid,
      battery: batt,
      curtailed,
      diesel,
      tariff: tariffAt(hour),
    });
  }

  const day = points.filter((p) => p.lead <= 24);
  const h = stepS / 3600;
  const sum = (f: (p: ForecastPoint) => number) => day.reduce((a, p) => a + f(p) * h, 0);
  const pvKWh: [number, number, number] = [sum((p) => p.pvBand[0]), sum((p) => p.pv), sum((p) => p.pvBand[1])];
  const windKWh: [number, number, number] = [sum((p) => p.windBand[0]), sum((p) => p.wind), sum((p) => p.windBand[1])];
  const loadKWh = sum((p) => p.load);
  const peak = day.reduce((a, p) => (p.net > a.net ? p : a), day[0]);
  const minS = day.reduce((a, p) => (p.soc < a.soc ? p : a), day[0]);
  const summary24: ForecastSummary = {
    pvKWh,
    windKWh,
    loadKWh,
    renewableFraction: Math.min(1, (pvKWh[1] + windKWh[1] - sum((p) => p.curtailed) - sum((p) => Math.max(0, -p.grid))) / Math.max(1, loadKWh)),
    peakNet: { kw: peak.net, t: peak.t },
    minSoc: { soc: minS.soc, t: minS.t },
    importKWh: sum((p) => Math.max(0, p.grid)),
    exportKWh: sum((p) => Math.max(0, -p.grid)),
    curtailedKWh: sum((p) => p.curtailed),
    dieselKWh: sum((p) => p.diesel),
    cost: sum((p) => Math.max(0, p.grid) * p.tariff),
  };

  return { issuedAt: s.t, stepS, points, summary24, advisories: advise(s, points, summary24) };
}

function advise(s: SimState, pts: ForecastPoint[], sum: ForecastSummary): Forecast['advisories'] {
  const out: Forecast['advisories'] = [];
  const fmtT = (t: number) => {
    const m = Math.floor((((t % 86400) + 86400) % 86400) / 60);
    return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  };
  const day = pts.filter((p) => p.lead <= 24);
  const curtail = day.filter((p) => p.curtailed > 5);
  if (sum.curtailedKWh > 20)
    out.push({
      tone: 'warn',
      title: `${Math.round(sum.curtailedKWh)} kWh of renewables at risk of curtailment`,
      text: `Surplus between ${fmtT(curtail[0].t)} and ${fmtT(curtail[curtail.length - 1].t)}. Shift deferrable loads (agro-processing, EV charging) into this window or enable export.`,
    });
  const peakWin = day.filter((p) => p.tariff >= 0.28);
  if (peakWin.length) {
    const socAtPeak = peakWin[0].soc;
    out.push(
      socAtPeak > 70
        ? { tone: 'good', title: 'Battery ready for the evening tariff peak', text: `Projected SoC at ${fmtT(peakWin[0].t)} is ${Math.round(socAtPeak)} %, enough to shave most of the 17:00–21:00 peak.` }
        : {
            tone: 'info',
            title: 'Consider pre-charging before the evening peak',
            text: `Projected SoC at ${fmtT(peakWin[0].t)} is only ${Math.round(socAtPeak)} %. The cost-optimal strategy charges off-peak to cut ${'$'}${(0.28 - 0.09).toFixed(2)}/kWh of arbitrage.`,
          },
    );
  }
  if (sum.minSoc.soc < s.controls.reserveSoc * 100 + 2)
    out.push({
      tone: 'warn',
      title: 'Outage resilience is reduced',
      text: `SoC is projected to sit at the ${Math.round(s.controls.reserveSoc * 100)} % reserve around ${fmtT(sum.minSoc.t)}. An outage then would need diesel support within about ${((s.controls.reserveSoc - s.batteries[0].socMin) * s.batteries[0].capacityKWh / Math.max(50, day.find((p) => p.t === sum.minSoc.t)?.load ?? 300)).toFixed(1)} h.`,
    });
  if (sum.dieselKWh > 1)
    out.push({ tone: 'crit', title: `${Math.round(sum.dieselKWh)} kWh of diesel generation expected`, text: 'The grid is unavailable and storage cannot cover the projected deficit. Check fuel levels and genset availability.' });
  const windy = day.filter((p) => p.windSpeed > 22);
  if (windy.length) out.push({ tone: 'warn', title: 'High-wind cut-out risk', text: `Forecast hub-height wind above 22 m/s around ${fmtT(windy[0].t)}. Turbines may park.` });
  out.push({
    tone: 'info',
    title: `Peak net demand ${Math.round(sum.peakNet.kw)} kW at ${fmtT(sum.peakNet.t)}`,
    text: `Expected renewable fraction over the next 24 h is ${Math.round(sum.renewableFraction * 100)} % with ${Math.round(sum.importKWh)} kWh imported (≈ ${'$'}${Math.round(sum.cost)}).`,
  });
  return out;
}

/** Mean absolute error between a forecast and actual samples at matching times. */
export function forecastError(f: Forecast, actual: { t: number; pv: number; load: number; wind: number }[]) {
  const byT = new Map(f.points.map((p) => [Math.round(p.t / f.stepS), p]));
  let n = 0;
  let ePv = 0;
  let eLoad = 0;
  let eWind = 0;
  let sPv = 0;
  let sLoad = 0;
  let bPv = 0;
  for (const a of actual) {
    const p = byT.get(Math.round(a.t / f.stepS));
    if (!p || a.t <= f.issuedAt) continue;
    n++;
    ePv += Math.abs(p.pv - a.pv);
    eLoad += Math.abs(p.load - a.load);
    eWind += Math.abs(p.wind - a.wind);
    sPv += a.pv;
    sLoad += a.load;
    bPv += p.pv - a.pv;
  }
  if (!n) return null;
  return {
    n,
    pvMAE: ePv / n,
    pvNMAE: sPv > 0 ? ePv / sPv : 0,
    pvBias: bPv / n,
    loadMAE: eLoad / n,
    loadMAPE: sLoad > 0 ? eLoad / sLoad : 0,
    windMAE: eWind / n,
  };
}
