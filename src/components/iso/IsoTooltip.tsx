import type { SimState } from '@/sim/types';

export type HoverId = 'solar' | 'wind' | 'grid' | 'diesel' | 'battery' | 'district' | 'hub';

const pw = (kw: number) => {
  const a = Math.abs(kw);
  return a >= 1000 ? `${(kw / 1000).toFixed(2)} MW` : `${kw.toFixed(a < 10 ? 1 : 0)} kW`;
};
const pct = (x: number) => `${Math.round(x * 100)}%`;

interface Tip {
  title: string;
  kind: string;
  text: string;
  rows: [string, string][];
}

/** Plain-language description and live readings for a plant component. */
export function describe(id: HoverId, s: SimState): Tip {
  const f = s.flows;
  switch (id) {
    case 'solar': {
      const kwp = s.pvArrays.reduce((a, p) => a + p.ratedKWp, 0);
      const inv = s.inverters.reduce((a, i) => a + i.ratedKW, 0);
      return {
        title: 'Solar PV farm',
        kind: 'Generation',
        text: 'Ground-mounted PV arrays convert sunlight into DC power. String inverters turn it into AC for the main bus; output follows irradiance and panel temperature.',
        rows: [
          ['Installed', `${kwp.toFixed(0)} kWp DC · ${inv.toFixed(0)} kW AC`],
          ['Irradiance', `${Math.round(s.weather.irradiance)} W/m²`],
          ['Output now', pw(f.pv)],
          ['Curtailed', pw(f.curtailed)],
        ],
      };
    }
    case 'wind': {
      const t = s.turbines[0];
      return {
        title: 'Wind turbines',
        kind: 'Generation',
        text: `${s.turbines.length} turbines start producing at ${t.cutIn} m/s, reach rated power at ${t.ratedSpeed} m/s and park above ${t.cutOut} m/s to protect the rotor.`,
        rows: [
          ['Rated', `${s.turbines.length} × ${t.ratedKW} kW`],
          ['Wind speed', `${s.weather.windSpeed.toFixed(1)} m/s`],
          ['Rotor speed', `${t.rotorRpm.toFixed(1)} rpm`],
          ['Output now', pw(f.wind)],
        ],
      };
    }
    case 'grid': {
      const g = s.grid;
      const tx = s.transformers.find((x) => x.carries === 'grid');
      return {
        title: 'Grid substation',
        kind: 'Utility connection',
        text: `Point of common coupling to the ${g.nominalKV} kV utility network. The breaker opens on a grid fault so the microgrid can island, then resynchronises when the grid returns.`,
        rows: [
          ['Grid', g.available ? 'Available' : 'Outage'],
          ['Breaker', g.breakerClosed ? 'Closed' : g.resyncTimerS > 0 ? `Resync in ${Math.ceil(g.resyncTimerS)} s` : 'Open'],
          ['Exchange', g.powerKW > 0.5 ? `Import ${pw(g.powerKW)}` : g.powerKW < -0.5 ? `Export ${pw(-g.powerKW)}` : 'None'],
          ...(tx ? ([['Transformer', `${pct(tx.loadingPct / 100)} loaded · ${tx.oilTemp.toFixed(0)} °C`]] as [string, string][]) : []),
        ],
      };
    }
    case 'diesel': {
      const run = s.diesels.filter((d) => d.state === 'running').length;
      const fuel = s.diesels.reduce((a, d) => a + d.fuelL, 0);
      return {
        title: 'Diesel gensets',
        kind: 'Backup generation',
        text: 'Standby generators that the EMS starts automatically when the grid is lost and the battery runs low. A minimum run time stops them from short-cycling.',
        rows: [
          ['Units', `${run} of ${s.diesels.length} running · ${s.diesels[0].ratedKW} kW each`],
          ['Output now', pw(f.diesel)],
          ['Fuel on site', `${fuel.toFixed(0)} L`],
          ['Auto-start', s.controls.dieselAutoStart ? 'Enabled' : 'Disabled'],
        ],
      };
    }
    case 'battery': {
      const b = s.batteries[0];
      return {
        title: 'Battery energy storage',
        kind: 'Storage',
        text: 'Containerised battery storage. It soaks up surplus solar and wind, covers evening peaks and forms the grid voltage and frequency when the site is islanded.',
        rows: [
          ['Capacity', `${b.capacityKWh} kWh · ±${b.maxDischargeKW} kW`],
          ['State of charge', pct(b.soc)],
          ['Power', b.powerKW < -0.5 ? `Charging ${pw(-b.powerKW)}` : b.powerKW > 0.5 ? `Discharging ${pw(b.powerKW)}` : 'Idle'],
          ['Temperature', `${b.temperature.toFixed(1)} °C`],
        ],
      };
    }
    case 'district': {
      const on = s.feeders.filter((x) => !x.shed).length;
      return {
        title: 'Load district',
        kind: 'Consumption',
        text: `${s.feeders.length} feeders supply the community. If supply runs short, deferrable feeders are shed first; critical loads (${s.feeders.filter((x) => x.loadClass === 'critical').map((x) => x.name).join(', ')}) stay on to the last.`,
        rows: [
          ['Demand', pw(f.demand)],
          ['Served', pw(f.load)],
          ['Feeders on', `${on} of ${s.feeders.length}`],
          ['Unserved', pw(f.unserved)],
        ],
      };
    }
    case 'hub': {
      const mode = s.bus.mode === 'grid-connected' ? 'Grid-connected' : s.bus.mode === 'islanded' ? 'Islanded' : 'Blackout';
      return {
        title: 'EMS controller & main bus',
        kind: 'Control',
        text: 'The energy management system balances every source against demand each second: it dispatches the battery, starts gensets, islands on grid loss and sheds load as a last resort.',
        rows: [
          ['Mode', mode],
          ['Grid former', s.bus.formingSource === 'none' ? 'None' : s.bus.formingSource],
          ['Frequency', `${s.bus.frequency.toFixed(2)} Hz`],
          ['Voltage', `${(s.bus.voltagePu * 415).toFixed(0)} V`],
        ],
      };
    }
  }
}
