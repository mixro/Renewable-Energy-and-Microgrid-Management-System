import {
  Activity,
  BarChart3,
  BatteryCharging,
  CloudSun,
  Factory,
  FlaskConical,
  Fuel,
  Gauge,
  GraduationCap,
  LineChart,
  Map,
  Settings2,
  ScrollText,
  Share2,
  Wind,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  description: string;
}

export const NAV: { section: string; items: NavItem[] }[] = [
  {
    section: 'Operations',
    items: [
      { to: '/', label: 'Control room', icon: Gauge, description: 'Live single-line diagram, power balance and alarms' },
      { to: '/network', label: 'Power network', icon: Share2, description: 'Complete single-line diagram from the utility line to every consumer' },
      { to: '/site', label: 'Site twin', icon: Map, description: 'Illustrated live view of the plant, weather and town' },
      { to: '/forecast', label: 'Forecasting', icon: LineChart, description: '48-hour generation, load and storage forecast' },
      { to: '/analytics', label: 'Analytics & reports', icon: BarChart3, description: 'KPIs, multi-day backtests, strategy comparison and printable reports' },
      { to: '/events', label: 'Event log', icon: ScrollText, description: 'Alarms, switching operations and EMS decisions' },
    ],
  },
  {
    section: 'Learn',
    items: [
      { to: '/learn', label: 'Learning center', icon: GraduationCap, description: 'Step-by-step lessons on the running microgrid' },
      { to: '/scenarios', label: 'Simulation center', icon: FlaskConical, description: 'Weather, outage and dispatch what-if simulations' },
    ],
  },
  {
    section: 'Assets',
    items: [
      { to: '/solar', label: 'Solar PV & inverters', icon: CloudSun, description: 'PV arrays, inverters, irradiance and clipping' },
      { to: '/wind', label: 'Wind turbines', icon: Wind, description: 'Turbines, power curve and wind resource' },
      { to: '/storage', label: 'Battery storage', icon: BatteryCharging, description: 'BESS state of charge, power and health' },
      { to: '/diesel', label: 'Diesel generators', icon: Fuel, description: 'Gensets, fuel and automatic start' },
      { to: '/grid', label: 'Grid & transformers', icon: Factory, description: 'Utility intertie, breakers, transformers and power quality' },
      { to: '/loads', label: 'Load distribution', icon: Activity, description: 'Feeders, priorities and load shedding' },
    ],
  },
  {
    section: 'Engineering',
    items: [
      { to: '/config', label: 'System design', icon: Settings2, description: 'Resize PV, wind, storage, diesel and grid limits, then compare designs before applying' },
    ],
  },
];

export const ALL_NAV = NAV.flatMap((s) => s.items);
