import { Activity, BatteryCharging, Cloud, Gauge, Leaf, PlugZap, Receipt, ScrollText, Sun, Thermometer, Workflow, TrendingUp, Wind } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { useSpark } from '@/state/useSpark';
import { Link } from 'react-router-dom';
import { Card } from '@/components/ui/Card';
import { Stat } from '@/components/ui/Stat';
import { LearnInvite } from '@/learn/LessonBar';
import { useLearn } from '@/learn/LearnContext';
import { useProgress } from '@/learn/progress';
import { NetworkView } from '@/components/network/NetworkView';
import { PowerBalanceChart } from '@/components/panels/PowerBalanceChart';
import { EventFeed } from '@/components/panels/EventFeed';
import { EnergyLedger } from '@/components/panels/EnergyLedger';
import { StatusBanner } from '@/components/panels/StatusBanner';
import { IsoPlantView } from '@/components/iso/IsoPlantView';
import { renewableShare } from '@/sim/engine';
import { useSim } from '@/state/SimulationContext';
import { SOURCE_COLORS } from '@/utils/colors';
import { fmt, money } from '@/utils/format';
import { tariffAt, tariffBand } from '@/sim/config';
import { hourOfDay } from '@/sim/time';

export default function Overview() {
  const { state: s, history } = useSim();
  const { lesson } = useLearn();
  const { lessons } = useProgress();
  const b = s.batteries[0];
  const share = renewableShare(s.flows);
  const g = s.grid.powerKW;
  const freqDev = Math.abs(s.bus.frequency - 50);
  const sLoad = useSpark((h) => h.load);
  const sShare = useSpark((h) => {
    const sup = h.pv + h.wind + Math.max(0, h.battery) + Math.max(0, h.grid) + h.diesel;
    return sup > 0 ? ((h.pv + h.wind + Math.max(0, h.battery) * 0.85) / sup) * 100 : 0;
  });
  const sSoc = useSpark((h) => h.soc);
  const sGrid = useSpark((h) => h.grid);
  const sFreq = useSpark((h) => h.frequency);
  // running spend rate in $/h: grid import at the TOU tariff plus diesel fuel
  const sCost = useSpark((h) => Math.max(0, h.grid) * tariffAt(hourOfDay(h.t)) + h.diesel * 0.33 * 1.45);
  return (
    <main className="page">
      <PageHeader
        description="Live operating picture of the microgrid: power flows, source mix, alarms and today's energy accounts."
        actions={
          <div className="conditions">
            <span className="chip">
              <Sun size={14} /> <strong>{Math.round(s.weather.irradiance)}</strong> W/m²
            </span>
            <span className="chip">
              <Cloud size={14} /> <strong>{Math.round(s.weather.cloudCover * 100)}</strong> % cloud
            </span>
            <span className="chip">
              <Wind size={14} /> <strong>{s.weather.windSpeed.toFixed(1)}</strong> m/s
            </span>
            <span className="chip">
              <Thermometer size={14} /> <strong>{s.weather.ambientTemp.toFixed(1)}</strong> °C
            </span>
          </div>
        }
      />
      {!lesson && !Object.keys(lessons).length && <LearnInvite />}
      <StatusBanner />
      <IsoPlantView s={s} />
      <div className="grid cols-6">
        <Stat
          label="Load served"
          spark={sLoad}
          icon={<Activity size={14} />}
          color={SOURCE_COLORS.load}
          value={fmt(s.flows.load)}
          unit="kW"
          foot={s.flows.unserved > 1 ? `${fmt(s.flows.unserved)} kW unserved` : `Demand ${fmt(s.flows.demand)} kW · all supplied`}
        />
        <Stat
          label="Renewable share"
          spark={sShare}
          sparkRange={[0, 100]}
          icon={<Leaf size={14} />}
          color={SOURCE_COLORS.wind}
          value={fmt(share * 100)}
          unit="%"
          foot={`PV ${fmt(s.flows.pv)} kW · wind ${fmt(s.flows.wind)} kW`}
        />
        <Stat
          label="Battery SoC"
          spark={sSoc}
          sparkRange={[0, 100]}
          icon={<BatteryCharging size={14} />}
          color={SOURCE_COLORS.battery}
          value={(b.soc * 100).toFixed(1)}
          unit="%"
          foot={b.mode === 'idle' ? 'Idle' : `${b.mode === 'charging' ? 'Charging' : 'Discharging'} ${fmt(Math.abs(b.powerKW))} kW`}
        />
        <Stat
          label="Grid exchange"
          spark={sGrid}
          icon={<PlugZap size={14} />}
          color={SOURCE_COLORS.grid}
          value={s.grid.breakerClosed ? fmt(Math.abs(g)) : '—'}
          unit={s.grid.breakerClosed ? 'kW' : undefined}
          foot={!s.grid.available ? 'Utility outage · islanded' : !s.grid.breakerClosed ? 'Re-synchronising' : g >= 0 ? `Importing · ${tariffBand(hourOfDay(s.t))} tariff $${s.grid.tariff.toFixed(2)}` : 'Exporting surplus'}
        />
        <Stat
          label="Bus frequency"
          spark={sFreq}
          icon={<Gauge size={14} />}
          color={freqDev > 0.5 ? 'var(--st-crit)' : freqDev > 0.2 ? 'var(--st-warn)' : 'var(--st-good)'}
          value={s.bus.mode === 'blackout' ? '0.00' : s.bus.frequency.toFixed(2)}
          unit="Hz"
          foot={`${(s.bus.voltagePu * 415).toFixed(0)} V · ${s.bus.formingSource === 'none' ? 'no' : s.bus.formingSource} reference`}
        />
        <Stat
          label="Cost today"
          spark={sCost}
          icon={<Receipt size={14} />}
          color="var(--accent)"
          value={money(s.today.cost)}
          foot={`${fmt(s.today.co2Kg)} kg CO₂ · ${fmt(s.today.fuelL)} L diesel`}
        />
      </div>

      <Card
        title="Live single-line diagram"
        icon={<Workflow size={16} />}
        actions={
          <Link to="/network" className="btn sm ghost">
            Open power network
          </Link>
        }
      >
        <NetworkView />
      </Card>

      <div className="grid cols-3">
        <Card className="span-2" title="Power balance" icon={<TrendingUp size={16} />} subtitle="Supply stacked above zero; battery charging and grid export below zero">
          <PowerBalanceChart history={history} />
        </Card>
        <Card title="Today's energy" icon={<Receipt size={16} />} subtitle="Since 00:00 · resets daily">
          <EnergyLedger c={s.today} />
        </Card>
      </div>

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
        <div style={{ maxHeight: 320, overflowY: 'auto' }}>
          <EventFeed events={s.events} limit={20} />
        </div>
      </Card>
    </main>
  );
}
