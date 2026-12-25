import { SITE } from './config';
import { clamp, gaussian } from './random';
import { dayOfYear, hourOfDay } from './time';
import type { Overrides, SimState, Weather } from './types';

const RAD = Math.PI / 180;

/** Solar elevation angle (degrees) from latitude, day of year and solar hour. */
export function solarElevation(doy: number, hour: number, latitude = SITE.latitude): number {
  const decl = 23.45 * Math.sin(RAD * (360 / 365) * (284 + doy));
  const hourAngle = 15 * (hour - 12);
  const sinEl =
    Math.sin(latitude * RAD) * Math.sin(decl * RAD) +
    Math.cos(latitude * RAD) * Math.cos(decl * RAD) * Math.cos(hourAngle * RAD);
  return Math.asin(clamp(sinEl, -1, 1)) / RAD;
}

/** Haurwitz clear-sky global horizontal irradiance model, W/m². */
export function clearSkyGHI(elevationDeg: number): number {
  if (elevationDeg <= 0) return 0;
  const cosZ = Math.sin(elevationDeg * RAD);
  return 1098 * cosZ * Math.exp(-0.059 / cosZ);
}

/** Kasten–Czeplak cloud attenuation. */
export function cloudAttenuation(cloudCover: number): number {
  return 1 - 0.75 * Math.pow(clamp(cloudCover, 0, 1), 3.4);
}

/** Typical diurnal shape of the wind resource (stronger in the afternoon & night). */
export function climatologicalWind(hour: number): number {
  return 6.2 + 1.6 * Math.sin(((hour - 9) / 24) * 2 * Math.PI) + 0.8 * Math.cos(((hour - 2) / 12) * 2 * Math.PI);
}

/** Typical diurnal ambient temperature, °C. */
export function climatologicalTemp(hour: number): number {
  return 24 + 6.5 * Math.sin(((hour - 9) / 24) * 2 * Math.PI);
}

/** Typical cloud cover for the season (afternoon convection). */
export function climatologicalCloud(hour: number): number {
  return clamp(0.28 + 0.18 * Math.exp(-((hour - 15) ** 2) / 8), 0, 1);
}

/**
 * Advance the stochastic weather process by dt seconds.
 * Cloud, wind and temperature anomalies follow Ornstein–Uhlenbeck processes
 * around their climatology so the twin produces believable, varied days.
 */
export function stepWeather(
  state: SimState,
  t: number,
  dt: number,
  rand: () => number,
  overrides: Overrides,
): { weather: Weather; noise: SimState['noise'] } {
  const hour = hourOfDay(t);
  const doy = dayOfYear(t);
  const ou = (x: number, tau: number, sigma: number) => {
    const k = Math.exp(-dt / tau);
    return x * k + sigma * Math.sqrt(1 - k * k) * gaussian(rand);
  };

  const noise = {
    cloud: ou(state.noise.cloud, 40 * 60, 0.22),
    wind: ou(state.noise.wind, 90 * 60, 2.1),
    temp: ou(state.noise.temp, 3 * 3600, 1.2),
  };

  const sunElevation = solarElevation(doy, hour);
  const clearSky = clearSkyGHI(sunElevation);
  const modelCloud = clamp(climatologicalCloud(hour) + noise.cloud, 0, 1);
  const cloudCover = overrides.cloudCover ?? modelCloud;
  // Passing clouds make the irradiance flicker; a clear sky is almost steady
  const flicker = dt < 120 ? (0.002 + 0.03 * cloudCover) * gaussian(rand) : 0;
  const irradiance = Math.max(0, clearSky * cloudAttenuation(cloudCover) * (1 + flicker));

  const modelWind = Math.max(0, climatologicalWind(hour) + noise.wind);
  const windSpeed = overrides.windSpeed ?? modelWind;

  const ambientTemp = climatologicalTemp(hour) + noise.temp - 3 * cloudCover;

  return {
    weather: { irradiance, clearSky, sunElevation, cloudCover, windSpeed, ambientTemp },
    noise,
  };
}
