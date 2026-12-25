import { BatteryCharging, Cloud, Map, Moon, Sun, Wind, Zap } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Stat } from '@/components/ui/Stat';
import { PageHeader } from '@/components/layout/PageHeader';
import { SiteTwin } from '@/components/site/SiteTwin';
import { StatusBanner } from '@/components/panels/StatusBanner';
import { EventFeed } from '@/components/panels/EventFeed';
import { formatClock } from '@/sim/time';
import { useSim } from '@/state/SimulationContext';
import { SOURCE_COLORS } from '@/utils/colors';
import { fmt } from '@/utils/format';

export default function Site() {
  const { state: s, jumpToHour } = useSim();
  const day = s.weather.sunElevation > 0;
  return (
    <main className="page">
      <PageHeader
        description="An illustrated, live view of the plant. Sky, sun, clouds, turbine rotors, genset exhaust, battery state and town lighting are all driven by the simulation. Each plot shows an asset, its cable to the site ring and its reading. Click a plot to open its page."
        actions={
          <div className="row wrap">
            <button className="btn sm" onClick={() => jumpToHour(6)}>
              <Sun size={14} /> Sunrise
            </button>
            <button className="btn sm" onClick={() => jumpToHour(12)}>
              Noon
            </button>
            <button className="btn sm" onClick={() => jumpToHour(19)}>
              <Moon size={14} /> Dusk
            </button>
          </div>
        }
      />
      <StatusBanner />
      <Card title="Site digital twin" icon={<Map size={16} />} subtitle={`${formatClock(s.t)} · ${day ? `sun ${fmt(s.weather.sunElevation)}° above horizon` : 'night'} · ${fmt(s.weather.cloudCover * 100)} % cloud`}>
        <p className="swipe-hint">Swipe sideways to see the whole site</p>
        <div className="site-wrap">
          <SiteTwin s={s} />
        </div>
      </Card>
      <div className="grid cols-4">
        <Stat label="Irradiance" icon={<Sun size={14} />} color={SOURCE_COLORS.pv} value={fmt(s.weather.irradiance)} unit="W/m²" foot={`Clear sky ${fmt(s.weather.clearSky)} W/m²`} />
        <Stat label="Cloud cover" icon={<Cloud size={14} />} color="var(--text-secondary)" value={fmt(s.weather.cloudCover * 100)} unit="%" foot={`Ambient ${s.weather.ambientTemp.toFixed(1)} °C`} />
        <Stat label="Wind" icon={<Wind size={14} />} color={SOURCE_COLORS.wind} value={s.weather.windSpeed.toFixed(1)} unit="m/s" foot={`Rotors at ${fmt(s.turbines[0].rotorRpm, 1)} rpm`} />
        <Stat label="Storage" icon={<BatteryCharging size={14} />} color={SOURCE_COLORS.battery} value={(s.batteries[0].soc * 100).toFixed(1)} unit="%" foot={`${s.batteries[0].mode} ${fmt(Math.abs(s.batteries[0].powerKW))} kW`} />
      </div>
      <Card title="Latest events" icon={<Zap size={16} />} flush>
        <EventFeed events={s.events} limit={6} />
      </Card>
    </main>
  );
}
