import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { hourOfDay } from '@/sim/time';
import type { SimState } from '@/sim/types';
import { SOURCE_COLORS } from '@/utils/colors';
import { fmt } from '@/utils/format';
import './site.css';
import { useRotor } from './useRotor';
import { usePlayback } from '@/components/flow/usePlayback';
import { FlowPath } from '@/components/flow/FlowPath';
import { FlowArrow } from '@/components/flow/FlowArrow';
import { SITE } from '@/sim/config';

const W = 1200;
const H = 560;
const GROUND = 400;
const BUS_Y = 492;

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
  const day: [string, string] = ['#123a6b', '#5d8fbf'];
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
  return [mix(top, '#3a4352', cloud * 0.55), mix(bottom, '#5b6574', cloud * 0.6)];
}

/** Underground cable with animated power flow towards (+) or away from (−) the bus. */
function Cable({ x, y, power, color, alive = true }: { x: number; y: number; power: number; color: string; alive?: boolean }) {
  const p = Math.abs(power);
  const active = alive && p > 0.5;
  return (
    <g>
      <path d={`M${x},${y} L${x},${BUS_Y}`} className="st-cable" />
      {active && <FlowPath d={`M${x},${y} L${x},${BUS_Y}`} power={power} color={color} scale={1.15} />}
      {/* arrow sits in the gap between the asset and its label; + power flows down into the bus */}
      {active && <FlowArrow x={x} y={y + 18} down={power >= 0} color={color} power={p} />}
    </g>
  );
}

function Label({ x, y, title, value, color }: { x: number; y: number; title: string; value: string; color: string }) {
  const w = Math.max(92, value.length * 8 + 24, title.length * 5.6 + 20);
  return (
    <g transform={`translate(${x - w / 2},${y})`} className="st-label">
      <rect width={w} height={36} rx={8} />
      <rect width={3} height={20} x={0} y={8} rx={1.5} fill={color} />
      <text x={10} y={14} className="st-label-title">
        {title}
      </text>
      <text x={10} y={29} className="st-label-value">
        {value}
      </text>
    </g>
  );
}

function Turbine({ x, rpm, stopped, power, onClick }: { x: number; rpm: number; stopped: boolean; power: number; onClick: () => void }) {
  const hubY = 150;
  // rotate in the hub's local frame: the pivot is exactly (0,0) = the hub
  const rotor = useRotor<SVGGElement>(stopped ? 0 : rpm);
  return (
    <g className="st-asset" onClick={onClick}>
      <path d={`M${x - 7},${GROUND} L${x - 2.5},${hubY} L${x + 2.5},${hubY} L${x + 7},${GROUND} Z`} fill="#c9d3e6" opacity={0.85} />
      <rect x={x - 8} y={hubY - 6} width={16} height={12} rx={4} fill="#dfe6f2" />
      <g transform={`translate(${x},${hubY})`}>
        <g ref={rotor}>
          {[0, 120, 240].map((a) => (
            <path key={a} d="M0,0 C4,-10 4,-52 0,-82 C-3,-52 -3,-10 0,0 Z" fill="#eef2f8" transform={`rotate(${a})`} />
          ))}
          <circle r={5} fill="#9aa8c3" />
        </g>
      </g>
      {stopped && (
        <text x={x} y={hubY - 96} textAnchor="middle" className="st-warn-text">
          PARKED
        </text>
      )}
      <Cable x={x} y={GROUND} power={power} color={SOURCE_COLORS.wind} />
    </g>
  );
}

export function SiteTwin({ s }: { s: SimState }) {
  const nav = useNavigate();
  const hour = hourOfDay(s.t);
  const elev = s.weather.sunElevation;
  const [skyTop, skyBottom] = skyColors(elev, s.weather.cloudCover);
  const night = elev < -4;
  const energised = s.bus.mode !== 'blackout';
  const b = s.batteries[0];
  const f = s.flows;

  // sun & moon positions along a simple arc
  const sunX = 60 + ((hour - 5) / 14) * (W - 120);
  const sunY = GROUND - 20 - Math.max(-30, elev) * 4.6;
  const moonHour = (hour + 12) % 24;
  const moonX = 60 + ((moonHour - 5) / 14) * (W - 120);
  const moonY = GROUND - 40 - Math.max(-30, (moonHour > 5 && moonHour < 19 ? Math.sin(((moonHour - 5) / 14) * Math.PI) * 55 : -20)) * 4.6;

  const clouds = useMemo(() => Array.from({ length: 9 }, (_, i) => ({ y: 40 + ((i * 53) % 150), scale: 0.7 + ((i * 37) % 10) / 12 })), []);
  const nClouds = Math.round(s.weather.cloudCover * 9);
  const stars = useMemo(() => Array.from({ length: 60 }, (_, i) => ({ x: (i * 197) % W, y: (i * 89) % 260, r: (i % 3) * 0.4 + 0.5 })), []);

  const pvGlow = Math.min(1, f.pv / 700);
  const runningDg = s.diesels.filter((d) => d.state === 'running');
  const shed = new Set(s.feeders.filter((x) => x.shed).map((x) => x.id));
  const lit = (id: string) => energised && !shed.has(id);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="site" role="img" aria-label="Illustrated digital twin of the microgrid site">
      <defs>
        <linearGradient id="sky" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={skyTop} />
          <stop offset="1" stopColor={skyBottom} />
        </linearGradient>
        <linearGradient id="ground" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={night ? '#0b1a14' : '#1d3a2b'} />
          <stop offset="1" stopColor={night ? '#050c0a' : '#0f1f18'} />
        </linearGradient>
        <linearGradient id="panel" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor={mix('#1b2d55', '#f2b33d', pvGlow * 0.55)} />
          <stop offset="1" stopColor={mix('#0f1a33', '#d28e05', pvGlow * 0.35)} />
        </linearGradient>
        <radialGradient id="sunglow">
          <stop offset="0" stopColor="#fff3c4" stopOpacity="0.9" />
          <stop offset="0.35" stopColor="#f2b33d" stopOpacity="0.35" />
          <stop offset="1" stopColor="#f2b33d" stopOpacity="0" />
        </radialGradient>
        {/* soft edges come from gradients, because a blur filter would be computed again for every frame */}
        {[
          ['cloudDay', '#e4eaf2'],
          ['cloudNight', '#3b455d'],
        ].map(([id, c]) => (
          <radialGradient key={id} id={id}>
            <stop offset="0.45" stopColor={c} />
            <stop offset="1" stopColor={c} stopOpacity="0" />
          </radialGradient>
        ))}
        <filter id="soft" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="6" />
        </filter>
      </defs>

      {/* sky */}
      <rect width={W} height={GROUND + 4} fill="url(#sky)" />
      <g opacity={night ? 1 : Math.max(0, Math.min(1, (-elev + 2) / 8))}>
        {stars.map((st, i) => (
          <circle key={i} cx={st.x} cy={st.y} r={st.r} fill="#dbe7ff" className="st-star" style={{ animationDelay: `${(i % 7) * 0.4}s` }} />
        ))}
      </g>
      {elev > -8 && (
        <g className="st-orb" transform={`translate(${sunX},${sunY})`} opacity={1 - s.weather.cloudCover * 0.6}>
          <circle r={70} fill="url(#sunglow)" />
          <circle r={18} fill="#ffe08a" />
        </g>
      )}
      {night && moonY < GROUND && (
        <g className="st-orb" transform={`translate(${moonX},${moonY})`}>
          <circle r={14} fill="#e8edf7" />
          <circle r={14} cx={6} cy={-4} fill={skyTop} />
        </g>
      )}
      <g className="st-clouds">
        {clouds.map((c, i) => (
          <Cloud key={i} i={i} y={c.y} scale={c.scale} wind={s.weather.windSpeed} shown={i < nClouds} night={night} cover={s.weather.cloudCover} />
        ))}
      </g>

      {/* wind: streaks drift faster in stronger wind */}
      {s.weather.windSpeed > 2 && (
        <g className="st-wind" aria-hidden="true">
          {[90, 140, 200, 250, 300, 340].map((y, i) => (
            <Gust key={y} i={i} y={y} wind={s.weather.windSpeed} />
          ))}
        </g>
      )}
      {/* rain under heavy cloud */}
      {s.weather.cloudCover > 0.88 && (
        <g className="st-rain" aria-hidden="true">
          {Array.from({ length: 46 }, (_, i) => (
            <line key={i} x1={(i * 173) % W} x2={((i * 173) % W) - 5} y1={0} y2={16} style={{ animationDelay: `${-(i * 0.137) % 0.9}s` }} />
          ))}
        </g>
      )}

      {/* distant hills */}
      <path d={`M0,${GROUND - 30} C200,${GROUND - 80} 340,${GROUND - 20} 520,${GROUND - 50} S860,${GROUND - 90} 1200,${GROUND - 40} L1200,${GROUND} L0,${GROUND} Z`} fill={night ? '#0a1522' : '#24425a'} opacity={0.7} />
      <rect y={GROUND} width={W} height={H - GROUND} fill="url(#ground)" />

      {/* ── utility grid: pylons & substation ── */}
      <g className="st-asset" onClick={() => nav('/grid')}>
        {[50, 150].map((x) => (
          <g key={x} stroke="#9aa8c3" strokeWidth={2} fill="none" opacity={0.85}>
            <path d={`M${x - 16},${GROUND} L${x},${GROUND - 150} L${x + 16},${GROUND}`} />
            <path d={`M${x - 26},${GROUND - 120} L${x + 26},${GROUND - 120} M${x - 20},${GROUND - 95} L${x + 20},${GROUND - 95} M${x - 11},${GROUND - 60} L${x + 11},${GROUND - 60}`} />
          </g>
        ))}
        <path
          d={`M0,${GROUND - 112} Q100,${GROUND - 90} 150,${GROUND - 120} T245,${GROUND - 62}`}
          className={`st-line ${s.grid.breakerClosed ? '' : 'dead'}`}
        />
        <path d={`M0,${GROUND - 88} Q100,${GROUND - 66} 150,${GROUND - 95} T245,${GROUND - 52}`} className={`st-line ${s.grid.breakerClosed ? '' : 'dead'}`} />
        <rect x={215} y={GROUND - 62} width={60} height={62} rx={4} fill="#26324d" stroke="#3a4b72" />
        <circle cx={235} cy={GROUND - 36} r={10} fill="none" stroke="#9aa8c3" strokeWidth={2} />
        <circle cx={255} cy={GROUND - 36} r={10} fill="none" stroke="#9aa8c3" strokeWidth={2} />
        {!s.grid.available && (
          <text x={140} y={GROUND - 170} textAnchor="middle" className="st-crit-text">
            ⚡ UTILITY OUTAGE
          </text>
        )}
        <Cable x={245} y={GROUND} power={s.grid.powerKW} color={SOURCE_COLORS.grid} alive={s.grid.breakerClosed} />
        <Label x={150} y={GROUND + 24} title="Grid" value={s.grid.breakerClosed ? `${fmt(s.grid.powerKW)} kW` : 'open'} color={SOURCE_COLORS.grid} />
      </g>

      {/* ── solar field ── */}
      <g className="st-asset" onClick={() => nav('/solar')}>
        {[0, 1, 2].map((row) => (
          <g key={row}>
            {Array.from({ length: 7 - row }, (_, i) => {
              const x = 320 + i * 38 + row * 16;
              const y = GROUND - 34 + row * 14;
              return (
                <g key={i}>
                  <line x1={x + 14} y1={y + 10} x2={x + 14} y2={y + 26} stroke="#55627d" strokeWidth={2} />
                  <path d={`M${x},${y + 14} L${x + 10},${y - 4} L${x + 40},${y - 4} L${x + 32},${y + 14} Z`} fill="url(#panel)" stroke="#5a7bb5" strokeWidth={0.8} />
                </g>
              );
            })}
          </g>
        ))}
        {/* light on the panels: more and brighter marks with more irradiance */}
        {s.weather.irradiance > 40 && (
          <g className="st-rays" opacity={Math.min(0.9, 0.15 + s.weather.irradiance / 1100)}>
            {Array.from({ length: 8 }, (_, i) => {
              const x = 340 + i * 30;
              return <line key={i} x1={x + (sunX - x) * 0.32} y1={GROUND - 40 + (sunY - GROUND + 40) * 0.32} x2={x} y2={GROUND - 40} />;
            })}
          </g>
        )}
        {pvGlow > 0.05 && <ellipse cx={450} cy={GROUND - 20} rx={160} ry={30} fill="#f2b33d" opacity={pvGlow * 0.12} filter="url(#soft)" />}
        <Cable x={450} y={GROUND + 6} power={f.pv} color={SOURCE_COLORS.pv} alive={energised} />
        <Label x={450} y={GROUND + 40} title={`Solar PV · ${fmt(s.pvArrays.reduce((a, p) => a + p.ratedKWp, 0))} kWp`} value={`${fmt(f.pv)} kW`} color={SOURCE_COLORS.pv} />
      </g>

      {/* ── wind turbines ── */}
      {s.turbines.map((t, i) => (
        <Turbine key={t.id} x={640 + i * (s.turbines.length > 2 ? 60 : 95)} rpm={t.rotorRpm} stopped={t.status === 'stopped'} power={energised ? t.powerKW : 0} onClick={() => nav('/wind')} />
      ))}
      <Label x={687} y={GROUND + 40} title={`Wind · ${s.turbines.length} × ${fmt(s.turbines[0]?.ratedKW ?? 0)} kW`} value={`${fmt(f.wind)} kW`} color={SOURCE_COLORS.wind} />

      {/* ── battery storage ── */}
      <g className="st-asset" onClick={() => nav('/storage')}>
        <rect x={800} y={GROUND - 52} width={96} height={52} rx={4} fill="#2a2f55" stroke="#6b63c9" />
        {Array.from({ length: 6 }, (_, i) => (
          <line key={i} x1={810 + i * 15} y1={GROUND - 46} x2={810 + i * 15} y2={GROUND - 6} stroke="#3b4277" strokeWidth={2} />
        ))}
        <rect x={906} y={GROUND - 50} width={12} height={46} rx={3} fill="#0b1222" stroke="#4a527f" />
        <rect x={908} y={GROUND - 48 + 42 * (1 - b.soc)} width={8} height={42 * b.soc} rx={2} fill={b.soc < s.controls.reserveSoc ? '#f0b429' : SOURCE_COLORS.battery} />
        {b.mode !== 'idle' && (
          <text x={848} y={GROUND - 60} textAnchor="middle" className="st-bess-arrow" fill={SOURCE_COLORS.battery}>
            {b.mode === 'charging' ? '▲ charging from bus' : '▼ discharging to bus'}
          </text>
        )}
        <Cable x={848} y={GROUND} power={b.powerKW} color={SOURCE_COLORS.battery} alive={energised && b.enabled} />
        <Label x={850} y={GROUND + 40} title={`BESS · SoC ${(b.soc * 100).toFixed(0)} %`} value={`${fmt(b.powerKW)} kW`} color={SOURCE_COLORS.battery} />
      </g>

      {/* ── diesel gensets ── */}
      <g className="st-asset" onClick={() => nav('/diesel')}>
        {s.diesels.map((d, i) => {
          const n = s.diesels.length;
          const x = 945 + i * (n > 2 ? 36 : 52);
          const on = d.state === 'running' || d.state === 'starting' || d.state === 'cooldown';
          return (
            <g key={d.id}>
              <rect x={x} y={GROUND - 34} width={n > 2 ? 32 : 44} height={34} rx={3} fill="#3b2a22" stroke={on ? SOURCE_COLORS.diesel : '#5a4335'} />
              <rect x={x + (n > 2 ? 22 : 30)} y={GROUND - 50} width={6} height={16} fill="#5a4335" />
              {on &&
                [0, 1, 2].map((k) => (
                  <circle key={k} cx={x + (n > 2 ? 25 : 33)} cy={GROUND - 54} r={5} className="st-smoke" style={{ animationDelay: `${k * 0.6}s` }} />
                ))}
            </g>
          );
        })}
        <Cable x={995} y={GROUND} power={f.diesel} color={SOURCE_COLORS.diesel} alive={runningDg.length > 0} />
        <Label x={995} y={GROUND + 40} title={`Diesel · ${runningDg.length}/${s.diesels.length} on`} value={`${fmt(f.diesel)} kW`} color={SOURCE_COLORS.diesel} />
      </g>

      {/* ── town / loads ── */}
      <g className="st-asset" onClick={() => nav('/loads')}>
        {/* hospital */}
        <rect x={1060} y={GROUND - 78} width={64} height={78} fill="#2a3550" stroke="#3a4b72" />
        <rect x={1084} y={GROUND - 72} width={16} height={16} rx={2} fill={lit('fd-1') ? '#f2545b' : '#3a3f4d'} />
        <path d={`M1092,${GROUND - 70} v12 M1086,${GROUND - 64} h12`} stroke="#fff" strokeWidth={3} opacity={lit('fd-1') ? 1 : 0.3} />
        {Array.from({ length: 6 }, (_, i) => (
          <rect key={i} x={1066 + (i % 3) * 19} y={GROUND - 48 + Math.floor(i / 3) * 20} width={12} height={10} fill={lit('fd-1') ? (night ? '#ffe29a' : '#9fc3ee') : '#141a28'} />
        ))}
        {/* water tower */}
        <rect x={1136} y={GROUND - 96} width={36} height={22} rx={6} fill="#33415f" stroke="#4b5c82" />
        <path d={`M1142,${GROUND - 74} L1138,${GROUND} M1166,${GROUND - 74} L1170,${GROUND} M1140,${GROUND - 40} L1168,${GROUND - 40}`} stroke="#4b5c82" strokeWidth={3} />
        <circle cx={1154} cy={GROUND - 85} r={4} fill={lit('fd-2') ? '#00a888' : '#3a3f4d'} />
        {/* street lights */}
        {[1050, 1132, 1190].map((x) => (
          <g key={x}>
            <line x1={x} y1={GROUND} x2={x} y2={GROUND - 40} stroke="#55627d" strokeWidth={2} />
            <circle cx={x} cy={GROUND - 42} r={3} fill={lit('fd-6') && night ? '#ffe29a' : '#3a3f4d'} />
            {lit('fd-6') && night && <circle cx={x} cy={GROUND - 42} r={14} fill="#ffe29a" opacity={0.18} filter="url(#soft)" />}
          </g>
        ))}
        <Cable x={1110} y={GROUND} power={-f.load} color={SOURCE_COLORS.load} alive={energised} />
        <Label x={1128} y={GROUND + 40} title={`Loads · ${shed.size ? `${shed.size} shed` : 'all on'}`} value={`${fmt(f.load)} kW`} color={SOURCE_COLORS.load} />
      </g>

      {/* ── main bus (buried cable trench) ── */}
      <rect x={230} y={BUS_Y - 3} width={900} height={6} rx={3} className={`st-bus ${s.bus.mode}`} />
      <text x={240} y={BUS_Y + 22} className="st-bus-text">
        11 kV SITE RING · {s.bus.mode === 'blackout' ? 'DE-ENERGISED' : `${(s.bus.voltagePu * SITE.mediumKV).toFixed(2)} kV · ${s.bus.frequency.toFixed(2)} Hz · ${s.bus.mode}`}
      </text>
      {!energised && <rect width={W} height={H} fill="#000" opacity={0.35} pointerEvents="none" />}
    </svg>
  );
}
