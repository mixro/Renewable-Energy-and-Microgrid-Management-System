import { useMemo, type KeyboardEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { hourOfDay } from '@/sim/time';
import type { SimState } from '@/sim/types';
import { SOURCE_COLORS } from '@/utils/colors';
import { fmt } from '@/utils/format';
import './site.css';
import { BatteryYard, DieselYard, HORIZON, SolarField, Substation, Town, Tree, WindFarm, type Shade } from './siteAssets';
import { useWidth } from '@/components/charts/plot';
import { usePlayback } from '@/components/flow/usePlayback';
import { FlowPath } from '@/components/flow/FlowPath';
import { FlowArrow } from '@/components/flow/FlowArrow';
import { SITE } from '@/sim/config';

const W = 1200;
const H = 622;
/** Upper edge of the visible sky */
const TOP = 40;
/** Front edge of the ground: below it the soil is cut open to show the buried cables. */
const CUT = 432;
const RING_Y = 486;
const CARD_Y = 508;
const CARD_H = 66;
/** Below this width in pixels the texts inside the picture would be too small to read */
const COMPACT_BELOW = 860;

/** Six plots side by side; the town is wider because it holds six feeders. */
const PLOT = {
  grid: { x: 112, w: 172 },
  solar: { x: 296, w: 172 },
  wind: { x: 480, w: 172 },
  storage: { x: 664, w: 172 },
  diesel: { x: 848, w: 172 },
  town: { x: 1062, w: 232 },
};

const across = (from: number, to: number): Keyframe[] => [{ transform: `translateX(${from}px)` }, { transform: `translateX(${to}px)` }];
const CLOUD_PATH = across(-160, 1360);
const GUST_PATH = across(-260, 1240);

/** Cloud that crosses the sky with the wind. `shown` fades it in and out, so clouds never pop up. */
function Cloud({ i, y, scale, wind, shown, night, cover }: { i: number; y: number; scale: number; wind: number; shown: boolean; night: boolean; cover: number }) {
  const ref = usePlayback<SVGGElement>(CLOUD_PATH, 60 * (1 + (i % 3) * 0.25), Math.min(2.4, 0.25 + wind / 5), (i * 0.37) % 1);
  return (
    <g ref={ref}>
      <g transform={`translate(0,${y}) scale(${scale})`} className="st-cloud" opacity={shown ? (night ? 0.35 : 0.55 + cover * 0.35) : 0}>
        <ellipse cx={0} cy={0} rx={70} ry={26} fill={`url(#cloud${night ? 'Night' : 'Day'})`} />
        <ellipse cx={-30} cy={-13} rx={40} ry={27} fill={`url(#cloud${night ? 'Night' : 'Day'})`} />
        <ellipse cx={24} cy={-18} rx={46} ry={31} fill={`url(#cloud${night ? 'Night' : 'Day'})`} />
      </g>
    </g>
  );
}

/** Wind streak: faster in stronger wind. */
function Gust({ i, y, wind }: { i: number; y: number; wind: number }) {
  const ref = usePlayback<SVGGElement>(GUST_PATH, 8 * (1 + (i % 3) * 0.2), Math.max(0.3, wind / 7), (i * 0.29) % 1);
  return (
    <g ref={ref}>
      <line x2={120} y1={y} y2={y} />
    </g>
  );
}

/** Mix two hex colours. */
function mix(a: string, b: string, k: number): string {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  const c = x.map((v, i) => Math.round(v + (y[i] - v) * Math.max(0, Math.min(1, k))));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

function skyColors(elev: number, cloud: number): [string, string] {
  const night: [string, string] = ['#030712', '#0b1530'];
  const dawn: [string, string] = ['#1a2552', '#c8693f'];
  const day: [string, string] = ['#2a68a8', '#b4d4ea'];
  let top: string;
  let bottom: string;
  if (elev < -6) [top, bottom] = night;
  else if (elev < 4) {
    const k = (elev + 6) / 10;
    top = mix(night[0], dawn[0], k);
    bottom = mix(night[1], dawn[1], k);
  } else {
    const k = Math.min(1, (elev - 4) / 16);
    top = mix(dawn[0], day[0], k);
    bottom = mix(dawn[1], day[1], k);
  }
  // overcast desaturates the sky
  return [mix(top, elev < -4 ? '#1b2230' : '#56657a', cloud * 0.85), mix(bottom, elev < -4 ? '#262f3f' : '#93a1af', cloud * 0.85)];
}

type PlotId = keyof typeof PLOT;

interface Reading {
  id: PlotId;
  title: string;
  value: string;
  detail: string;
  /** Power into the ring (+) or out of it (−), kW */
  power: number;
  live: boolean;
  color: string;
  warn?: boolean;
  page: string;
}

/** What the card of every plot says, from the utility intake to the town. */
function readings(s: SimState): Reading[] {
  const f = s.flows;
  const b = s.batteries[0];
  const energised = s.bus.mode !== 'blackout';
  const pvRated = s.pvArrays.reduce((a, p) => a + p.ratedKWp, 0);
  const running = s.diesels.filter((d) => d.state === 'running').length;
  const dark = energised ? s.feeders.filter((x) => x.shed || x.breaker !== 'closed').length : s.feeders.length;
  const grid = s.grid.breakerClosed ? s.grid.powerKW : 0;
  const battery = energised && b.enabled ? b.powerKW : 0;
  const kW = (p: number) => `${fmt(Math.abs(p))} kW`;
  return [
    {
      id: 'grid',
      title: 'Utility grid',
      value: kW(grid),
      detail: !s.grid.available ? 'Outage on the utility line' : !s.grid.breakerClosed ? 'Breaker open' : grid > 0.5 ? 'Importing' : grid < -0.5 ? 'Exporting' : 'Connected, no exchange',
      warn: !s.grid.available || !s.grid.breakerClosed,
      power: grid,
      live: s.grid.breakerClosed,
      color: SOURCE_COLORS.grid,
      page: '/grid',
    },
    {
      id: 'solar',
      title: 'Solar field',
      value: kW(f.pv),
      detail: f.pv < 0.5 && s.weather.sunElevation <= 0 ? `No sun · ${fmt(pvRated)} kWp` : `${fmt((f.pv / Math.max(1, pvRated)) * 100)} % of ${fmt(pvRated)} kWp`,
      power: f.pv,
      live: energised,
      color: SOURCE_COLORS.pv,
      page: '/solar',
    },
    {
      id: 'wind',
      title: 'Wind farm',
      value: kW(f.wind),
      detail: `${s.turbines.length} × ${fmt(s.turbines[0]?.ratedKW ?? 0)} kW · ${s.weather.windSpeed.toFixed(1)} m/s`,
      warn: s.turbines.some((t) => t.status === 'stopped'),
      power: f.wind,
      live: energised,
      color: SOURCE_COLORS.wind,
      page: '/wind',
    },
    {
      id: 'storage',
      title: 'Battery',
      value: kW(battery),
      detail: `${!b.enabled ? 'Switched off' : battery < -0.5 ? 'Charging' : battery > 0.5 ? 'Discharging' : 'Idle'} · ${fmt(b.soc * 100)} % full`,
      warn: !b.enabled || b.soc < s.controls.reserveSoc,
      power: battery,
      live: energised && b.enabled,
      color: SOURCE_COLORS.battery,
      page: '/storage',
    },
    {
      id: 'diesel',
      title: 'Diesel generators',
      value: kW(f.diesel),
      detail: running ? `${running} of ${s.diesels.length} running` : s.diesels.some((d) => d.state === 'starting') ? 'Starting' : `Standby · ${s.diesels.length} units`,
      power: f.diesel,
      live: running > 0,
      color: SOURCE_COLORS.diesel,
      page: '/diesel',
    },
    {
      id: 'town',
      title: 'Town',
      value: kW(energised ? f.load : 0),
      detail: dark ? `${dark} of ${s.feeders.length} feeders without supply` : `All ${s.feeders.length} feeders supplied`,
      warn: dark > 0,
      power: -f.load,
      live: energised,
      color: SOURCE_COLORS.load,
      page: '/loads',
    },
  ];
}

/** One plot of the site: the asset, its cable to the ring and its reading, all on the same centre line. */
function Plot({ r, compact, children }: { r: Reading; compact: boolean; children: ReactNode }) {
  const nav = useNavigate();
  const { x, w } = PLOT[r.id];
  const active = r.live && Math.abs(r.power) > 0.5;
  const left = x - w / 2;
  const cable = `M${x},${CUT} V${RING_Y}`;
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    nav(r.page);
  };
  // in the compact view the cards below the picture are the links for the keyboard and screen readers
  const link = compact ? { 'aria-hidden': true } : { role: 'link', tabIndex: 0, 'aria-label': `${r.title}: ${r.value}, ${r.detail}`, onKeyDown };
  return (
    <g className="st-asset" onClick={() => nav(r.page)} {...link}>
      {/* invisible area, so the whole plot reacts to the pointer */}
      <rect x={left} y={HORIZON - 40} width={w} height={CARD_Y + CARD_H - HORIZON + 40} fill="transparent" />
      {children}
      <path d={cable} className="st-cable" />
      {active && <FlowPath d={cable} power={r.power} color={r.color} scale={1.1} />}
      {active && (
        <g transform={`translate(${x},${(CUT + RING_Y) / 2 - 1}) scale(${compact ? 1.45 : 1})`}>
          <FlowArrow x={0} y={0} down={r.power >= 0} color={r.color} power={0} />
        </g>
      )}
      {!compact && (
        <g transform={`translate(${left},${CARD_Y})`} className="st-card">
          <rect width={w} height={CARD_H} rx={8} className="st-card-box" />
          <rect x={10} y={11} width={9} height={9} rx={2.5} fill={r.color} />
          <text x={25} y={20} className="st-card-title">
            {r.title}
          </text>
          <text x={10} y={41} className="st-card-value">
            {r.value}
          </text>
          <text x={10} y={57} className={`st-card-detail ${r.warn ? 'warn' : ''}`}>
            {r.detail}
          </text>
        </g>
      )}
    </g>
  );
}

/** Message plate over a plot. */
function Notice({ x, y, text, k, critical }: { x: number; y: number; text: string; k: number; critical?: boolean }) {
  const w = text.length * 6.9 + 22;
  return (
    <g transform={`translate(${Math.max(16, x - (w * k) / 2)},${y}) scale(${k})`} className={`st-notice ${critical ? 'critical' : ''}`} pointerEvents="none">
      <rect width={w} height={22} rx={6} />
      <text x={w / 2} y={15} textAnchor="middle">
        {text}
      </text>
    </g>
  );
}

const MODE_TEXT = { 'grid-connected': 'Connected to the grid', islanded: 'Running as an island', blackout: 'No voltage' };

/** Part of the site shown in one picture, in site coordinates. */
interface View {
  x: number;
  y: number;
  w: number;
  h: number;
  plots: PlotId[];
}
const WHOLE: View = { x: 0, y: TOP, w: W, h: H - TOP, plots: ['grid', 'solar', 'wind', 'storage', 'diesel', 'town'] };
/** Narrow screens show the same site in two pieces, cut between the wind farm and the battery. */
const PIECES: View[] = [
  { x: 12, y: 58, w: 560, h: 446, plots: ['grid', 'solar', 'wind'] },
  { x: 572, y: 226, w: 614, h: 278, plots: ['storage', 'diesel', 'town'] },
];
/** Side by side, the second piece shows more sky so that both have the same height. */
const PIECES_WIDE: View[] = [PIECES[0], { ...PIECES[1], y: 15, h: 489 }];
const SIDE_BY_SIDE_FROM = 560;

export function SiteTwin({ s }: { s: SimState }) {
  const [box, width] = useWidth();
  const cards = readings(s);
  const wide = width >= SIDE_BY_SIDE_FROM;
  const volts = `${(s.bus.voltagePu * SITE.mediumKV).toFixed(2)} kV · ${s.bus.frequency.toFixed(2)} Hz`;
  return (
    <div ref={box}>
      {width >= COMPACT_BELOW && <Scene s={s} cards={cards} view={WHOLE} />}
      {width > 0 && width < COMPACT_BELOW && (
        <div className={`site-pieces ${wide ? 'wide' : ''}`}>
          {(wide ? PIECES_WIDE : PIECES).map((view) => (
            <div key={view.x} className="site-piece">
              <Scene s={s} cards={cards} view={view} compact />
              <div className="site-cards">
                {cards
                  .filter((r) => view.plots.includes(r.id))
                  .map((r) => (
                    <Link key={r.id} to={r.page} className="site-card">
                      <span className="site-card-title">
                        <i style={{ background: r.color }} />
                        {r.id === 'diesel' ? 'Diesel' : r.title}
                      </span>
                      <strong>{r.value}</strong>
                      <span className={r.warn ? 'warn' : ''}>{r.detail}</span>
                    </Link>
                  ))}
              </div>
            </div>
          ))}
          <p className="site-foot">
            <strong>11 kV site ring</strong> {MODE_TEXT[s.bus.mode]}
            {s.bus.mode !== 'blackout' && ` · ${volts}`}
            <br />
            Arrow down: power into the ring. Arrow up: power out of the ring.
          </p>
        </div>
      )}
    </div>
  );
}

function Scene({ s, cards, view, compact = false }: { s: SimState; cards: Reading[]; view: View; compact?: boolean }) {
  const hour = hourOfDay(s.t);
  const elev = s.weather.sunElevation;
  const [skyTop, skyBottom] = skyColors(elev, s.weather.cloudCover);
  const night = elev < -4;
  const energised = s.bus.mode !== 'blackout';
  const b = s.batteries[0];
  const f = s.flows;

  /** 1 in full daylight, 0 at night: everything on the ground follows it */
  const daylight = Math.max(0, Math.min(1, (elev + 6) / 16)) * (1 - s.weather.cloudCover * 0.25);
  const c: Shade = (day, dark) => mix(dark, day, daylight);

  // sun & moon positions along a simple arc
  const sky = (k: number) => view.x + 60 + k * (view.w - 120);
  const sunX = sky((hour - 5) / 14);
  const sunY = HORIZON - Math.max(-30, elev) * 3.1;
  const moonHour = (hour + 12) % 24;
  const moonX = sky((moonHour - 5) / 14);
  const moonY = HORIZON - (moonHour > 5 && moonHour < 19 ? Math.sin(((moonHour - 5) / 14) * Math.PI) * 250 : -90);

  const clouds = useMemo(() => Array.from({ length: 9 }, (_, i) => ({ y: 84 + ((i * 53) % 100), scale: 0.7 + ((i * 37) % 10) / 12 })), []);
  const nClouds = Math.round(s.weather.cloudCover * 9);
  const stars = useMemo(() => Array.from({ length: 70 }, (_, i) => {
        // scattered evenly but without visible rows
        const rnd = (k: number) => Math.abs(Math.sin((i + 1) * k) * 43758.5453) % 1;
        return { x: rnd(12.9898) * W, y: TOP + rnd(78.233) * 250, r: 0.5 + rnd(39.425) * 0.9 };
      }), []);

  const pvGlow = Math.min(1, f.pv / Math.max(1, s.pvArrays.reduce((a, p) => a + p.ratedKWp, 0)));
  const parked = s.turbines.some((x) => x.status === 'stopped');

  // what each length of the ring carries, added up from the grid intake towards the town
  const nodes = Object.values(PLOT).map((p) => p.x);
  const feeds = cards.slice(0, 5).map((r) => r.power);
  const carried = feeds.map((_, i) => feeds.slice(0, i + 1).reduce((a, p) => a + p, 0));

  const has = (id: PlotId) => view.plots.includes(id);
  const art: Record<PlotId, () => ReactNode> = {
    grid: () => <Substation x={PLOT.grid.x} live={s.grid.available} c={c} />,
    solar: () => (
      <>
        <SolarField x={PLOT.solar.x} c={c} />
        {/* light on the panels: more and brighter marks with more irradiance */}
        {s.weather.irradiance > 40 && (
          <g className="st-rays" opacity={Math.min(0.9, 0.15 + s.weather.irradiance / 1100)}>
            {Array.from({ length: 6 }, (_, i) => {
              const x = PLOT.solar.x - 70 + i * 25;
              return <line key={i} x1={x + (sunX - x) * 0.24} y1={350 + (sunY - 350) * 0.24} x2={x} y2={350} />;
            })}
          </g>
        )}
        {pvGlow > 0.05 && <path d="M207,404 L214,353 H352 L359,404 Z" fill="#ffe9a8" opacity={pvGlow * 0.16} pointerEvents="none" />}
      </>
    ),
    wind: () => <WindFarm x={PLOT.wind.x} turbines={s.turbines} c={c} />,
    storage: () => <BatteryYard x={PLOT.storage.x} soc={b.soc} low={b.soc < s.controls.reserveSoc} c={c} />,
    diesel: () => <DieselYard x={PLOT.diesel.x} diesels={s.diesels} c={c} />,
    town: () => <Town x={PLOT.town.x} s={s} night={elev < 2} c={c} />,
  };
  const k = compact ? 1.5 : 1;

  return (
    <svg viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} className="site" role="group" aria-label="Illustrated digital twin of the microgrid site">
      <defs>
        <linearGradient id="sky" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={skyTop} />
          <stop offset="1" stopColor={skyBottom} />
        </linearGradient>
        <linearGradient id="ground" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={c('#7fa678', '#12241c')} />
          <stop offset="1" stopColor={c('#5c8a5a', '#0c1a14')} />
        </linearGradient>
        <linearGradient id="soil" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#2b2a2c" />
          <stop offset="0.35" stopColor="#1a1e29" />
          <stop offset="1" stopColor="#101725" />
        </linearGradient>
        <linearGradient id="panel" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor={c('#4a7fc0', '#1b2d55')} />
          <stop offset="1" stopColor={c('#1d3f78', '#0f1a33')} />
        </linearGradient>
        <linearGradient id="tower" x1="0" x2="1">
          <stop offset="0" stopColor={c('#ffffff', '#8a97ad')} />
          <stop offset="1" stopColor={c('#b3bfce', '#4d5a70')} />
        </linearGradient>
        <radialGradient id="sunglow">
          <stop offset="0" stopColor="#fff3c4" stopOpacity="0.9" />
          <stop offset="0.35" stopColor="#ffd98a" stopOpacity="0.35" />
          <stop offset="1" stopColor="#ffd98a" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="lampglow">
          <stop offset="0" stopColor="#ffe29a" stopOpacity="0.55" />
          <stop offset="1" stopColor="#ffe29a" stopOpacity="0" />
        </radialGradient>
        {/* soft edges come from gradients, because a blur filter would be computed again for every frame */}
        {[
          ['cloudDay', mix('#f3f6fa', '#7d8897', s.weather.cloudCover ** 3)],
          ['cloudNight', '#3b455d'],
        ].map(([id, col]) => (
          <radialGradient key={id} id={id}>
            <stop offset="0.45" stopColor={col} />
            <stop offset="1" stopColor={col} stopOpacity="0" />
          </radialGradient>
        ))}
      </defs>

      {/* ── sky ── */}
      <rect width={W} height={HORIZON + 4} fill="url(#sky)" />
      <g opacity={(night ? 1 : Math.max(0, Math.min(1, (-elev + 2) / 8))) * (1 - s.weather.cloudCover * 0.8)}>
        {stars.map((st, i) => (
          <circle key={i} cx={st.x} cy={st.y} r={st.r} fill="#dbe7ff" className="st-star" style={{ animationDelay: `${(i % 7) * 0.4}s` }} />
        ))}
      </g>
      {elev > -8 && has('grid') && (
        <g className="st-orb" transform={`translate(${sunX},${sunY})`} opacity={1 - s.weather.cloudCover * 0.6}>
          <circle r={70} fill="url(#sunglow)" />
          <circle r={18} fill="#fff0b8" />
        </g>
      )}
      {night && moonY < HORIZON && has('grid') && (
        <g className="st-orb" transform={`translate(${moonX},${moonY})`}>
          <path d="M4,-13.5 A14,14 0 1 0 13,6 A11,11 0 0 1 4,-13.5 Z" fill="#e8edf7" />
        </g>
      )}
      <g className="st-clouds">
        {clouds.map((cl, i) => (
          <Cloud key={i} i={i} y={cl.y} scale={cl.scale} wind={s.weather.windSpeed} shown={i < nClouds} night={night} cover={s.weather.cloudCover} />
        ))}
      </g>
      {/* wind: streaks drift faster in stronger wind */}
      {s.weather.windSpeed > 2 && (
        <g className="st-wind" aria-hidden="true">
          {[90, 140, 200, 250, 300].map((y, i) => (
            <Gust key={y} i={i} y={y} wind={s.weather.windSpeed} />
          ))}
        </g>
      )}

      {/* ── land: hills, tree line, one level site and a service road ── */}
      <path d={`M0,316 C160,284 300,330 470,312 S800,282 960,310 S1130,300 1200,318 V${HORIZON + 4} H0 Z`} fill={c('#8fb0bd', '#0d1826')} />
      <path d={`M0,338 C220,318 420,346 640,332 S1020,326 1200,340 V${HORIZON + 4} H0 Z`} fill={c('#6f9a83', '#0e1f1c')} />
      <rect y={HORIZON} width={W} height={CUT - HORIZON} fill="url(#ground)" />
      {[204, 388, 572, 756, 940].map((x) => (
        <g key={x}>
          <Tree x={x - 5} y={364} k={0.8} c={c} />
          <Tree x={x + 6} y={370} c={c} />
        </g>
      ))}
      <rect y={410} width={W} height={15} fill={c('#6b7076', '#1a2027')} />
      <path d={`M0,417.5 H${W}`} stroke={c('#e8e4d4', '#4a4f55')} strokeWidth={1.2} strokeDasharray="16 14" />

      {/* ── buried side ── */}
      <rect y={CUT} width={W} height={H - CUT} fill="url(#soil)" />
      <rect y={CUT} width={W} height={3} fill={c('#3f6440', '#0a1510')} />
      <rect x={nodes[0] - 14} y={RING_Y - 8} width={nodes[5] - nodes[0] + 28} height={16} rx={8} className="st-duct" />
      <path d={`M${nodes[0]},${RING_Y} H${nodes[5]}`} className={`st-ring ${s.bus.mode}`} />
      {energised && carried.map((p, i) => <FlowPath key={i} d={`M${nodes[i] + 9},${RING_Y} H${nodes[i + 1] - 9}`} power={p} color="#ffffff" scale={0.75} />)}

      {/* ── the plots ── */}
      {cards
        .filter((r) => has(r.id))
        .map((r) => (
          <Plot key={r.id} r={r} compact={compact}>
            {art[r.id]()}
          </Plot>
        ))}

      {/* switchgear where each plot joins the ring */}
      {nodes.map((x) => (
        <rect key={x} x={x - 6} y={RING_Y - 6} width={12} height={12} rx={2.5} className={`st-node ${s.bus.mode}`} pointerEvents="none" />
      ))}

      {/* rain under heavy cloud */}
      {s.weather.cloudCover > 0.88 && (
        <g className="st-rain" aria-hidden="true" pointerEvents="none">
          {Array.from({ length: 46 }, (_, i) => (
            <line key={i} x1={(i * 173) % W} x2={((i * 173) % W) - 5} y1={0} y2={16} style={{ animationDelay: `${-(i * 0.137) % 0.9}s` }} />
          ))}
        </g>
      )}

      {!s.grid.available && <Notice k={k} x={PLOT.grid.x} y={214 - 22 * k} text="UTILITY OUTAGE" critical />}
      {parked && has('wind') && <Notice k={k} x={PLOT.wind.x} y={66} text="PARKED: HIGH WIND" />}
      {!energised && <Notice k={k} x={PLOT.town.x} y={268 - 22 * k} text="BLACKOUT" critical />}

      {!compact && (
        <>
          <text x={PLOT.grid.x - PLOT.grid.w / 2} y={600} className="st-foot">
            <tspan className="st-foot-strong">11 kV site ring</tspan>
            <tspan dx={12}>{MODE_TEXT[s.bus.mode]}</tspan>
            {energised && <tspan dx={12}>{`${(s.bus.voltagePu * SITE.mediumKV).toFixed(2)} kV`}</tspan>}
            {energised && <tspan dx={12}>{`${s.bus.frequency.toFixed(2)} Hz`}</tspan>}
          </text>
          <text x={PLOT.town.x + PLOT.town.w / 2} y={600} textAnchor="end" className="st-foot">
            Arrow down: power into the ring. Arrow up: power out of the ring.
          </text>
        </>
      )}
    </svg>
  );
}
