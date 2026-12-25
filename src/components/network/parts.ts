import { CAP_BANK, lineCurrent } from '@/sim/models/reactive';
import { SITE } from '@/sim/config';
import { patchAsset, setControl, setFeederBreaker } from '@/state/actions';
import type { SimState } from '@/sim/types';
import { fmt } from '@/utils/format';

export type PartId = string;

export interface PartInfo {
  title: string;
  kind: string;
  /** What the equipment is for, in plain words */
  what: string;
  /** What it is doing at this moment */
  now: string;
  rows: [string, string][];
  page?: string;
  /** An operation the student can carry out on this part */
  op?: { label: string; danger?: boolean; apply: (s: SimState) => SimState };
}

const kw = (v: number) => `${fmt(Math.abs(v))} kW`;
const amps = (p: number, q: number, kv: number) => `${fmt(lineCurrent(p, q, kv), kv > 1 ? 1 : 0)} A`;

const TX_TEXT: Record<string, string> = {
  grid: 'Steps the utility voltage down from 33 kV to the 11 kV site ring. It works in both directions, so surplus can also leave through it.',
  generation: 'Steps the 415 V from the solar inverters and wind turbines up to 11 kV. At a higher voltage the same power needs less current, so cables lose less.',
  load: 'Steps 11 kV down to the 415 V that consumers use. All customer power passes through here, so it is the transformer to watch at peak demand.',
  storage: 'Connects the battery converter to the 11 kV ring. Power flows up when the battery discharges and down when it charges.',
  diesel: 'Steps the generator voltage up to the 11 kV ring. It only carries power while a genset runs.',
};

/** Order of the guided tour: from the sources to the consumers. */
export const TOUR: PartId[] = ['utility', 'tx-1', 'cb-1', 'ring', 'pv-1', 'inv-1', 'wt-1', 'tx-2', 'bess', 'dg-1', 'tx-3', 'loadbus', 'capbank', 'fd-1', 'fd-5'];

export function describePart(id: PartId, s: SimState): PartInfo | null {
  const live = s.bus.mode !== 'blackout';
  const pu = s.bus.voltagePu;
  const lv = SITE.nominalVoltageKV * pu;
  const mv = SITE.mediumKV * pu;
  const g = s.grid;
  const b = s.batteries[0];
  const f = s.flows;

  if (id === 'utility')
    return {
      title: 'Utility 33 kV line',
      kind: 'Source',
      what: 'The connection to the national grid. While it is connected, the grid sets the voltage and the frequency, and it fills every gap between local production and demand.',
      now: !g.available
        ? 'There is no voltage on the line. The microgrid must live on its own sources.'
        : !g.breakerClosed
          ? 'The line has voltage, but the main breaker is open, so no power is exchanged.'
          : g.powerKW > 0.5
            ? `The site is buying ${kw(g.powerKW)}.`
            : g.powerKW < -0.5
              ? `The site is selling ${kw(g.powerKW)}.`
              : 'Local production matches the demand, so almost nothing is exchanged.',
      rows: [
        ['Voltage', g.available ? '33 kV' : '0 kV'],
        ['Active power', kw(g.powerKW)],
        ['Reactive power', `${fmt(g.kvar)} kvar`],
        ['Price now', `$${g.tariff.toFixed(2)} per kWh`],
      ],
      page: '/grid',
      op: g.available
        ? { label: 'Simulate a grid failure', danger: true, apply: (x) => ({ ...x, overrides: { ...x.overrides, gridOutage: true } }) }
        : { label: 'Bring the grid back', apply: (x) => ({ ...x, overrides: { ...x.overrides, gridOutage: false } }) },
    };

  const tx = s.transformers.find((x) => x.id === id);
  if (tx)
    return {
      title: tx.name,
      kind: 'Transformer',
      what: TX_TEXT[tx.carries],
      now:
        tx.status === 'offline'
          ? 'No voltage on this transformer.'
          : `It carries ${fmt(Math.hypot(tx.powerKW, tx.kvar))} kVA, which is ${fmt(tx.loadingPct)} % of its rating, and turns ${fmt(tx.lossesKW, 1)} kW into heat.`,
      rows: [
        ['Rating', `${fmt(tx.ratedKVA)} kVA`],
        ['Voltage', `${tx.primaryKV} / ${tx.secondaryKV} kV`],
        [`Current at ${tx.primaryKV} kV`, amps(tx.powerKW, tx.kvar, tx.primaryKV)],
        [`Current at ${tx.secondaryKV} kV`, amps(tx.powerKW, tx.kvar, tx.secondaryKV)],
        ['Oil temperature', `${tx.oilTemp.toFixed(0)} °C`],
      ],
      page: '/grid',
    };

  if (id === 'cb-1')
    return {
      title: 'CB-01 · Main breaker',
      kind: 'Switchgear and protection',
      what: 'The switch between the microgrid and the utility. Its protection relay opens it within about 80 ms when the utility fails, so the site never feeds a dead line. Before it closes again, a sync-check relay compares voltage, frequency and phase angle.',
      now: g.breakerClosed
        ? 'Closed: the microgrid runs in step with the utility.'
        : s.controls.islandCommand
          ? 'Open on operator command: planned island.'
          : g.available
            ? `Open: the utility is back and must stay healthy for 5 minutes (${fmt(g.resyncTimerS)} of 300 s).`
            : 'Open: the utility has failed and the site runs as an island.',
      rows: [
        ['Position', g.breakerClosed ? 'Closed' : 'Open'],
        ['Protection', '27/59, 81O/U, 81R, 25'],
        ['Current', amps(g.powerKW, g.kvar, 11)],
      ],
      page: '/grid',
      op: s.controls.islandCommand
        ? { label: 'Reconnect to the utility', apply: setControl('islandCommand', false) }
        : g.breakerClosed
          ? { label: 'Open breaker (planned island)', danger: true, apply: setControl('islandCommand', true) }
          : undefined,
    };

  if (id === 'ring')
    return {
      title: '11 kV site ring',
      kind: 'Busbar',
      what: 'The meeting point of the microgrid. Every source feeds it and the consumers draw from it. At every instant the power going in must equal the power going out plus losses, or the frequency moves.',
      now: !live
        ? 'Dead: no source is forming a voltage.'
        : `${s.bus.formingSource === 'grid' ? 'The utility' : s.bus.formingSource === 'battery' ? 'The battery converter' : 'A diesel genset'} sets the voltage and the frequency.`,
      rows: [
        ['Voltage', live ? `${mv.toFixed(2)} kV` : '0 kV'],
        ['Frequency', live ? `${s.bus.frequency.toFixed(2)} Hz` : '0 Hz'],
        ['Network losses', `${fmt(f.losses, 1)} kW`],
        ['Mode', s.bus.mode],
      ],
      page: '/grid',
    };

  const pv = s.pvArrays.find((x) => x.id === id);
  if (pv)
    return {
      title: pv.name,
      kind: 'Solar array (DC)',
      what: 'Solar cells turn light directly into direct current. More light gives more current. Hot cells give a little less voltage, so a cool sunny day is best.',
      now: pv.dcPowerKW > 0.5 ? `${fmt(pv.poaIrradiance)} W/m² falls on the panels. They can give ${kw(pv.dcPowerKW)} of DC power.` : pv.enabled ? 'No useful light, so no power.' : 'Taken out of service.',
      rows: [
        ['Rating', `${fmt(pv.ratedKWp)} kWp`],
        ['Modules', `${fmt(pv.modules)} × 550 W`],
        ['Cell temperature', `${pv.cellTemp.toFixed(0)} °C`],
        ['DC power available', kw(pv.dcPowerKW)],
      ],
      page: '/solar',
    };

  const inv = s.inverters.find((x) => x.id === id);
  if (inv)
    return {
      title: inv.name,
      kind: 'Inverter (DC to AC)',
      what: 'Turns the direct current of the panels into 50 Hz alternating current. It also searches for the best working point of the panels (MPPT) and stops at once when the grid voltage is lost.',
      now:
        inv.status === 'fault'
          ? 'Tripped. The panels still have light, but nothing reaches the network.'
          : inv.acOutKW > 0.5
            ? `Delivers ${kw(inv.acOutKW)} at ${(inv.efficiency * 100).toFixed(1)} % efficiency.${inv.clippingKW > 1 ? ` The panels could give ${kw(inv.clippingKW)} more than it can convert (clipping).` : ''}${inv.curtailedKW > 1 ? ` The controller holds back ${kw(inv.curtailedKW)}.` : ''}`
            : inv.enabled
              ? 'Waiting for light.'
              : 'Switched off.',
      rows: [
        ['Rating', `${fmt(inv.ratedKW)} kW`],
        ['DC in', kw(inv.dcInKW)],
        ['AC out', kw(inv.acOutKW)],
        ['Heat sink', `${inv.temperature.toFixed(0)} °C`],
      ],
      page: '/solar',
      op: { label: inv.enabled ? 'Switch inverter off' : 'Switch inverter on', danger: inv.enabled, apply: patchAsset('inverters', inv.id, { enabled: !inv.enabled }) },
    };

  const wt = s.turbines.find((x) => x.id === id);
  if (wt)
    return {
      title: wt.name,
      kind: 'Wind turbine',
      what: 'The power in the wind grows with the cube of the wind speed: twice the wind gives eight times the power. A full converter turns the variable generator output into clean 50 Hz.',
      now:
        wt.status === 'fault'
          ? 'Tripped with the rotor braked.'
          : wt.status === 'stopped'
            ? `Parked, because ${wt.windSpeed.toFixed(1)} m/s is above the safe limit of ${wt.cutOut} m/s.`
            : wt.powerKW > 0.5
              ? `${wt.windSpeed.toFixed(1)} m/s of wind gives ${kw(wt.powerKW)}.`
              : wt.enabled
                ? `Waiting: the wind (${wt.windSpeed.toFixed(1)} m/s) is below ${wt.cutIn} m/s.`
                : 'Switched off.',
      rows: [
        ['Rating', `${fmt(wt.ratedKW)} kW`],
        ['Wind at hub', `${wt.windSpeed.toFixed(1)} m/s`],
        ['Rotor speed', `${wt.rotorRpm.toFixed(0)} rpm`],
        ['Output', kw(wt.powerKW)],
      ],
      page: '/wind',
      op: { label: wt.enabled ? 'Stop turbine' : 'Start turbine', danger: wt.enabled, apply: patchAsset('turbines', wt.id, { enabled: !wt.enabled }) },
    };

  if (id === 'collector')
    return {
      title: 'Renewables board',
      kind: 'Busbar, 415 V',
      what: 'Collects the output of all solar inverters and wind turbines, so that one transformer can lift it to 11 kV.',
      now: `${kw(f.pv + f.wind)} of solar and wind power passes through.${f.curtailed > 1 ? ` Another ${kw(f.curtailed)} is held back, because nobody can use it.` : ''}`,
      rows: [
        ['Solar', kw(f.pv)],
        ['Wind', kw(f.wind)],
        ['Curtailed', kw(f.curtailed)],
      ],
      page: '/solar',
    };

  if (id === 'bess')
    return {
      title: b.name,
      kind: 'Battery storage and converter',
      what: 'Stores energy as chemistry in lithium cells. Its two-way converter charges from surplus and discharges when there is a shortage. In an island it takes over the job of the grid and forms the voltage and the frequency.',
      now:
        b.status === 'fault'
          ? 'Tripped: the battery management system opened the DC contactors.'
          : !b.enabled
            ? 'Out of service.'
            : `${b.mode === 'charging' ? `Charging with ${kw(b.powerKW)}` : b.mode === 'discharging' ? `Discharging ${kw(b.powerKW)}` : 'Idle'}${b.gridForming ? ', and forming the grid' : ''}.`,
      rows: [
        ['State of charge', `${(b.soc * 100).toFixed(1)} %`],
        ['Energy left', `${fmt(b.soc * b.capacityKWh)} of ${fmt(b.capacityKWh)} kWh`],
        ['Converter rating', `${fmt(b.maxDischargeKW)} kW`],
        ['Cell temperature', `${b.temperature.toFixed(0)} °C`],
      ],
      page: '/storage',
      op: { label: b.enabled ? 'Take battery out of service' : 'Put battery back in service', danger: b.enabled, apply: patchAsset('batteries', b.id, { enabled: !b.enabled }) },
    };

  const dg = s.diesels.find((x) => x.id === id);
  if (dg)
    return {
      title: dg.name,
      kind: 'Diesel genset',
      what: 'The last reserve. An engine turns a generator at a fixed speed, and the speed sets the frequency. It can start on a dead network (black start), but it burns fuel and should not run below 30 % load.',
      now: {
        off: 'On standby, ready to start.',
        starting: 'Cranking and warming up. This takes about 45 seconds.',
        running: `Running with ${kw(dg.powerKW)} and burning ${fmt(dg.fuelRateLph)} litres per hour.`,
        cooldown: 'Running without load to cool down before it stops.',
        fault: 'Did not start. It needs a technician.',
      }[dg.state],
      rows: [
        ['Rating', `${fmt(dg.ratedKW)} kW`],
        ['Fuel', `${fmt(dg.fuelL)} of ${fmt(dg.tankL)} L`],
        ['Mode', dg.control],
        ['Run hours', `${fmt(dg.runHours)} h`],
      ],
      page: '/diesel',
      op:
        dg.control === 'manual-on'
          ? { label: 'Return genset to automatic', apply: patchAsset('diesels', dg.id, { control: 'auto' }) }
          : { label: 'Start genset by hand', apply: patchAsset('diesels', dg.id, { control: 'manual-on' }) },
    };

  if (id === 'loadbus')
    return {
      title: '415 V load board',
      kind: 'Busbar',
      what: 'Splits the supply into six feeders. Each feeder has its own breaker, so a fault on one does not take the others down.',
      now: live ? `${kw(f.load)} is being served${f.unserved > 1 ? `, and ${kw(f.unserved)} is without supply` : ' and nobody is without supply'}.` : 'Dead: all consumers are without supply.',
      rows: [
        ['Voltage', `${fmt(lv * 1000)} V`],
        ['Current', amps(f.load, s.reactive.source, Math.max(0.01, lv))],
        ['Power factor', s.reactive.powerFactor.toFixed(3)],
      ],
      page: '/loads',
    };

  if (id === 'capbank')
    return {
      title: 'Capacitor bank',
      kind: 'Power factor correction',
      what: 'Motors need reactive power to build their magnetic field. Capacitors supply it on the spot, so it does not have to travel through the cables and transformers.',
      now:
        s.reactive.capacitor > 0
          ? `${fmt(s.reactive.capacitor / CAP_BANK.stepKvar)} of ${CAP_BANK.steps} steps are in and supply ${fmt(s.reactive.capacitor)} of the ${fmt(s.reactive.load)} kvar that the loads draw.`
          : `No steps are in. The full ${fmt(s.reactive.load)} kvar comes through the transformers.`,
      rows: [
        ['Size', `${CAP_BANK.steps} × ${CAP_BANK.stepKvar} kvar`],
        ['Target power factor', String(CAP_BANK.targetPf)],
        ['Power factor now', s.reactive.powerFactor.toFixed(3)],
      ],
      page: '/grid',
      op: { label: s.controls.pfCorrection ? 'Switch capacitors off' : 'Switch capacitors on', danger: s.controls.pfCorrection, apply: setControl('pfCorrection', !s.controls.pfCorrection) },
    };

  const fd = s.feeders.find((x) => x.id === id);
  if (fd) {
    const why = {
      critical: 'Critical: it is never shed, because lives or basic services depend on it.',
      essential: 'Essential: it is only shed when switching off the deferrable feeders is not enough.',
      deferrable: 'Deferrable: it can wait, so it is the first to be shed in a shortage.',
    }[fd.loadClass];
    return {
      title: fd.name,
      kind: 'Consumer feeder',
      what: why,
      now:
        fd.breaker === 'tripped'
          ? 'Its breaker tripped on an earth fault. Find the fault before you close it.'
          : fd.breaker === 'open'
            ? 'Its breaker was opened by hand.'
            : !live
              ? 'Dark: the network is dead.'
              : fd.shed
                ? `Shed by the controller. It would need ${kw(fd.demandKW)}.`
                : `Uses ${kw(fd.servedKW)}.`,
      rows: [
        ['Demand', kw(fd.demandKW)],
        ['Served', kw(fd.servedKW)],
        ['Power factor', fd.powerFactor.toFixed(2)],
        ['Current', amps(fd.servedKW, fd.kvar, Math.max(0.01, lv))],
      ],
      page: '/loads',
      op: { label: fd.breaker === 'closed' ? 'Open feeder breaker' : 'Close feeder breaker', danger: fd.breaker === 'closed', apply: setFeederBreaker(fd.id, fd.breaker === 'closed' ? 'open' : 'closed') },
    };
  }
  return null;
}
