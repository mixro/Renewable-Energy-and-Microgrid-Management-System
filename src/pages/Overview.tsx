import { Activity, BatteryCharging, Gauge, Leaf, PlugZap, Receipt, ScrollText, Workflow, TrendingUp } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card } from '@/components/ui/Card';
import { Stat } from '@/components/ui/Stat';
import { SingleLineDiagram } from '@/components/diagram/SingleLineDiagram';
import { PowerBalanceChart } from '@/components/panels/PowerBalanceChart';
import { EventFeed } from '@/components/panels/EventFeed';
import { EnergyLedger } from '@/components/panels/EnergyLedger';
import { StatusBanner } from '@/components/panels/StatusBanner';
import { renewableShare } from '@/sim/engine';
import { useSim } from '@/state/SimulationContext';
import { SOURCE_COLORS } from '@/utils/colors';
import { fmt, money } from '@/utils/format';
import { tariffBand } from '@/sim/config';
import { hourOfDay } from '@/sim/time';

export default function Overview() {
  const { state: s, history } = useSim();
  const b = s.batteries[0];
  const share = renewableShare(s.flows);
  const g = s.grid.powerKW;
  const freqDev = Math.abs(s.bus.frequency - 50);
  return (
    <main className="page">
      <StatusBanner />
      <div className="grid cols-6">
        <Stat
          label="Load served"
          icon={<Activity size={14} />}
          color={SOURCE_COLORS.load}
          value={fmt(s.flows.load)}
          unit="kW"
          foot={s.flows.unserved > 1 ? `${fmt(s.flows.unserved)} kW unserved` : `Demand ${fmt(s.flows.demand)} kW · all supplied`}
        />
        <Stat
          label="Renewable share"
          icon={<Leaf size={14} />}
          color={SOURCE_COLORS.wind}
          value={fmt(share * 100)}
          unit="%"
          foot={`PV ${fmt(s.flows.pv)} kW · wind ${fmt(s.flows.wind)} kW`}
        />
        <Stat
          label="Battery SoC"
          icon={<BatteryCharging size={14} />}
          color={SOURCE_COLORS.battery}
          value={(b.soc * 100).toFixed(1)}
          unit="%"
          foot={b.mode === 'idle' ? 'Idle' : `${b.mode === 'charging' ? 'Charging' : 'Discharging'} ${fmt(Math.abs(b.powerKW))} kW`}
        />
        <Stat
          label="Grid exchange"
          icon={<PlugZap size={14} />}
          color={SOURCE_COLORS.grid}
          value={s.grid.breakerClosed ? fmt(Math.abs(g)) : '—'}
          unit={s.grid.breakerClosed ? 'kW' : undefined}
          foot={!s.grid.available ? 'Utility outage · islanded' : !s.grid.breakerClosed ? 'Re-synchronising' : g >= 0 ? `Importing · ${tariffBand(hourOfDay(s.t))} tariff $${s.grid.tariff.toFixed(2)}` : 'Exporting surplus'}
        />
        <Stat
          label="Bus frequency"
          icon={<Gauge size={14} />}
          color={freqDev > 0.5 ? 'var(--st-crit)' : freqDev > 0.2 ? 'var(--st-warn)' : 'var(--st-good)'}
          value={s.bus.mode === 'blackout' ? '0.00' : s.bus.frequency.toFixed(2)}
          unit="Hz"
          foot={`${(s.bus.voltagePu * 415).toFixed(0)} V · ${s.bus.formingSource === 'none' ? 'no' : s.bus.formingSource} reference`}
        />
        <Stat
          label="Cost today"
          icon={<Receipt size={14} />}
          color="var(--accent)"
          value={money(s.today.cost)}
          foot={`${fmt(s.today.co2Kg)} kg CO₂ · ${fmt(s.today.fuelL)} L diesel`}
        />
      </div>

      <div className="grid cols-3">
        <Card
          className="span-2"
          title="Live single-line diagram"
          icon={<Workflow size={16} />}
          subtitle="Animated conductors show the direction and magnitude of real power flow. Click equipment to drill down."
        >
          <SingleLineDiagram s={s} />
        </Card>
        <Card
          title="Alarms & switching events"
          icon={<ScrollText size={16} />}
          flush
          actions={
            <Link to="/events" className="btn sm ghost">
              View all
            </Link>
          }
        >
          <div style={{ maxHeight: 470, overflowY: 'auto' }}>
            <EventFeed events={s.events} limit={20} />
          </div>
        </Card>
      </div>

      <div className="grid cols-3">
        <Card className="span-2" title="Power balance" icon={<TrendingUp size={16} />} subtitle="Supply stacked above zero; battery charging and grid export below zero">
          <PowerBalanceChart history={history} />
        </Card>
        <Card title="Today's energy" icon={<Receipt size={16} />} subtitle="Since 00:00 · resets daily">
          <EnergyLedger c={s.today} />
        </Card>
      </div>
    </main>
  );
}
