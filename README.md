# GridTwin · Renewable Energy & Microgrid Management System

A real-time **digital twin** of a solar, wind, battery and diesel microgrid, built with React + Vite + TypeScript.

The twin runs a physics-based simulation in the browser: PV arrays and inverters, wind turbines, a lithium-ion battery
energy storage system (BESS), diesel gensets, transformers, the utility grid connection and six prioritised load feeders.
An energy-management system (EMS) dispatches every source each tick, handles grid failures with automatic islanding,
starts diesel generators, sheds non-critical load and re-synchronises to the utility when it returns.

## Features

- **Learning center** – ten guided lessons that run on the live system: each step opens the right page, points at the right part, sets a task and checks that it was done. Lessons start from the same conditions for every student, can be resumed, and never touch the saved plant. A searchable list explains the words and formulas.
- **Fault finding, quizzes and results** – fourteen equipment faults to diagnose from the operator's call (where, what, first action: 40 + 40 + 20 points), eight quizzes, a results page that students save as a file, and an instructor page to hide a fault behind an exercise code, collect a class list and show the answers.
- **Power network** – complete single-line diagram (33 kV, 11 kV, 415 V and DC) with marks that move with the live power, breakers that swing open and closed, colour by source or by voltage, readings in kW or ampere, a guided tour, and an explanation with live readings and operations for every part.
- **Control room** – isometric plant view, the network diagram, KPI tiles, power-balance chart, alarm feed.
- **How it works** – every asset page has a moving explanation driven by the live values (cell to sine wave, cube law, lithium ions, genset start). Two trainers let students synchronise the breaker by hand and keep the frequency of an island in balance.
- **Asset views** – Solar PV & inverters, wind turbines, battery storage, diesel generators, grid & transformers, load distribution.
- **Simulation center** – automatic mode (stages follow the clock) or guided mode (a “Next stage” button, with a way back). Add equipment faults to the running plant, or build and save scenarios from faults, outages, weather and demand. Ready-made scenarios: changing solar irradiance, battery charging from surplus, grid failure, automatic source switching, storms.
- **Forecasting** – rolling 48-hour solar, wind and load forecast with P10–P90 bands, projected battery SoC and grid exchange, EMS advisories, and a day-ahead forecast scored against measurements (MAE, nMAE, bias, MAPE).
- **Site twin** – illustrated live landscape of the plant: sky and sun follow the clock, clouds follow cloud cover and wind, rotors spin at the modelled rpm, gensets smoke when running, town lights go out when feeders are shed.
- **Analytics & reports** – today's KPIs (renewable fraction, self-sufficiency, CO₂ avoided, savings vs grid-only, capacity factors), 3/7/14-day backtests comparing the three dispatch strategies under identical weather, daily ledger, CSV export and a print / PDF report.
- **System design** – resize PV, inverters, wind, BESS, diesel, grid limits and demand; backtest the draft against the in-service design, then apply it to the live twin (saved in the browser).
- **Alarm centre** – unacknowledged warnings and criticals in the top bar, with acknowledge-all.
- Adjustable simulation speed (real time → 1 h per second), pause, reset and deterministic seeded weather.

## Simulation model (summary)

| Component | Model |
|---|---|
| Sun & weather | Solar geometry + Haurwitz clear-sky GHI, Kasten–Czeplak cloud attenuation, Ornstein–Uhlenbeck cloud / wind / temperature processes |
| PV array | Plane-of-array gain, NOCT cell temperature, power temperature coefficient, soiling & DC losses |
| Inverter | Load-dependent efficiency curve, AC clipping, EMS curtailment set-point, heat-sink temperature |
| Wind turbine | Cubic power curve between cut-in / rated / cut-out speeds, high-wind shutdown |
| BESS | SoC window, charge/discharge efficiency (√RTE), CC/CV taper, temperature, cycle count & SoH fade |
| Diesel genset | Start-up delay, minimum load, minimum run time, cool-down, Willans-line fuel model |
| Transformer | No-load + load losses, loading from real and reactive power, IEC-style top-oil temperature |
| Network | 33 kV utility line, 11 kV site ring, 415 V consumer board; five transformers, feeder breakers with earth-fault tripping |
| Reactive power | Power factor per feeder, automatic 8 × 25 kvar capacitor bank, line currents |
| Equipment faults | 14 faults with physical effects (`src/sim/faults.ts`), such as a failed inverter fan, a soiled array or a genset that does not start |
| Grid | Planned islanding, import/export limits, time-of-use tariff, outage detection, 5-minute re-synchronisation |
| Loads | Profile-based feeders (hospital, water, residential, commercial, industrial) with critical / essential / deferrable priority |

## Getting started

```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # type-check + production build to dist/
npm run preview   # serve the production build
```

Requires Node.js 20.19+ (22 recommended).

## Deploying to Netlify

`netlify.toml` is included, so Netlify picks the settings up automatically:

- **Build command:** `npm run build`
- **Publish directory:** `dist`
- **Node version:** 22 (set in `netlify.toml`)
- SPA fallback redirect `/* → /index.html (200)` so deep links such as `/storage` work.

## Project structure

```
src/
  sim/            simulation engine (pure TypeScript, no React)
    models/       PV, inverter, wind, battery, diesel, transformer, load models
    engine.ts     time-step + energy-management dispatch
    scenarios.ts  scripted, narrated what-if scenarios
    forecast.ts   probabilistic forecast + dispatch projection
    weather.ts    solar geometry and stochastic weather
  learn/          learning center: lessons, lesson bar, words and formulas, saved progress,
                  fault exercises, quizzes, results and instructor tools
  state/          React context running the simulation loop
  components/     layout, UI kit, charts, single-line diagram, panels
  pages/          routed views
  styles/         design tokens and component styles
```
