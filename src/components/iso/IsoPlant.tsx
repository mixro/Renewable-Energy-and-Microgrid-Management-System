import { useMemo, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Zap } from 'lucide-react';
import { useRotor } from '@/components/site/useRotor';
import { FlowPath } from '@/components/flow/FlowPath';
import { SOURCE_COLORS } from '@/utils/colors';
import type { SimState } from '@/sim/types';
import { fmt } from '@/utils/format';
import '@/components/site/site.css';
import './iso.css';

/* ── isometric projection ─────────────────────────────────────────────── */
// plant spans x 252..1301; the side margins leave room for the overlay cards
const VB_X = 70;
const VB_Y = -66;
const VB_W = 1410;
const VB_H = 790;
const OX = 800;
const OY = 118;
const KX = 38; // px per unit along screen-x
const KY = 22; // px per unit along screen-y
const KZ = 44; // px per unit of height

type P3 = [number, number, number];
const iso = ([x, y, z]: P3): [number, number] => [OX + (x - y) * KX, OY + (x + y) * KY - z * KZ];
const pts = (ps: P3[]) => ps.map((p) => iso(p).map((v) => v.toFixed(1)).join(',')).join(' ');

const SLAB_H = 0.32;
const TEAL = 'var(--iso-teal)';

interface BoxProps {
  x: number;
  y: number;
  z?: number;
  w: number;
  d: number;
  h: number;
  top: string;
  left: string;
  right: string;
  stroke?: string;
  className?: string;
}

/** Axis-aligned box: draws the three faces visible from the camera. */
function Box({ x, y, z = 0, w, d, h, top, left, right, stroke = 'var(--iso-edge)', className }: BoxProps) {
  const t: P3[] = [
    [x, y, z + h],
    [x + w, y, z + h],
    [x + w, y + d, z + h],
    [x, y + d, z + h],
  ];
  const fx: P3[] = [
    [x + w, y, z],
    [x + w, y + d, z],
    [x + w, y + d, z + h],
    [x + w, y, z + h],
  ];
  const fy: P3[] = [
    [x, y + d, z],
    [x + w, y + d, z],
    [x + w, y + d, z + h],
    [x, y + d, z + h],
  ];
  return (
    <g className={className}>
      <polygon points={pts(fy)} fill={left} stroke={stroke} strokeWidth={0.8} />
      <polygon points={pts(fx)} fill={right} stroke={stroke} strokeWidth={0.8} />
      <polygon points={pts(t)} fill={top} stroke={stroke} strokeWidth={0.8} />
    </g>
  );
}

/** Raised platform each asset sits on, with a glowing rim when it is active. */
function Slab({ cx, cy, size = 4.4, active, children, onClick, label, hid }: { cx: number; cy: number; size?: number; active: boolean; children?: ReactNode; onClick?: () => void; label: string; hid: string }) {
  const x = cx - size / 2;
  const y = cy - size / 2;
  const rim: P3[] = [
    [x, y, SLAB_H],
    [x + size, y, SLAB_H],
    [x + size, y + size, SLAB_H],
    [x, y + size, SLAB_H],
  ];
  return (
    <g className="iso-slab" onClick={onClick} role="link" aria-label={label} data-hover={hid}>
      <Box x={x} y={y} w={size} d={size} h={SLAB_H} top="var(--iso-slab-top)" left="var(--iso-slab-left)" right="var(--iso-slab-right)" />
      <polygon points={pts(rim)} fill="none" stroke={active ? TEAL : 'var(--iso-rim)'} strokeWidth={active ? 1.4 : 1} opacity={active ? 0.75 : 0.6} />
      {children}
    </g>
  );
}

/* ── assets ───────────────────────────────────────────────────────────── */

function SolarField({ cx, cy, level }: { cx: number; cy: number; level: number }) {
  const panels: ReactNode[] = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 3; c++) {
      const x = cx - 1.85 + c * 1.25;
      const y = cy - 1.8 + r * 0.95;
      const z = SLAB_H + 0.12;
      const quad: P3[] = [
        [x, y + 0.62, z],
        [x + 1.05, y + 0.62, z],
        [x + 1.05, y, z + 0.38],
        [x, y, z + 0.38],
      ];
      panels.push(
        <g key={`${r}-${c}`}>
          <polygon points={pts(quad)} fill={`url(#isoPanel)`} stroke="#5b708f" strokeWidth={0.7} />
          <polygon points={pts(quad)} fill="#f2c14e" opacity={level * 0.22} />
        </g>,
      );
    }
  }
  return <g>{panels}</g>;
}

function IsoTurbine({ x, y, rpm }: { x: number; y: number; rpm: number }) {
  const [bx, by] = iso([x, y, SLAB_H]);
  const top = by - 150;
  const rotor = useRotor<SVGGElement>(rpm, (el, deg) => el.setAttribute('transform', `rotate(${deg.toFixed(2)})`));
  return (
    <g>
      <ellipse cx={bx} cy={by} rx={10} ry={5} fill="var(--iso-shadow)" opacity={0.6} />
      <path d={`M${bx - 4},${by} L${bx - 1.6},${top} L${bx + 1.6},${top} L${bx + 4},${by} Z`} fill="var(--iso-tower)" />
      <rect x={bx - 6} y={top - 5} width={12} height={9} rx={3} fill="var(--iso-nacelle)" />
      <g transform={`translate(${bx},${top})`}>
        <g ref={rotor}>
          {[0, 120, 240].map((a) => (
            <path key={a} d="M0,0 C3,-8 3,-44 0,-66 C-2.4,-44 -2.4,-8 0,0 Z" fill="var(--iso-blade)" transform={`rotate(${a})`} />
          ))}
        </g>
        <circle r={4} fill={TEAL} />
      </g>
    </g>
  );
}

function BatteryBank({ cx, cy, soc, active }: { cx: number; cy: number; soc: number; active: boolean }) {
  const units: ReactNode[] = [];
  const lit = Math.round(soc * 6);
  let k = 0;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 2; c++) {
      const x = cx - 1.7 + c * 1.8;
      const y = cy - 1.7 + r * 1.15;
      const on = k < lit;
      units.push(
        <g key={k}>
          <Box x={x} y={y} z={SLAB_H} w={1.5} d={0.85} h={0.75} top="#d7dde6" left="#9aa5b5" right="#b9c2cf" />
          {/* state-of-charge indicator strip on the front face */}
          <polygon points={pts([[x + 0.15, y + 0.85, SLAB_H + 0.5], [x + 1.35, y + 0.85, SLAB_H + 0.5], [x + 1.35, y + 0.85, SLAB_H + 0.58], [x + 0.15, y + 0.85, SLAB_H + 0.58]])} fill={on ? (active ? TEAL : '#9887ef') : 'var(--iso-off)'} className={active && k === lit - 1 ? 'iso-charging' : undefined} />
        </g>,
      );
      k++;
    }
  }
  return <g>{units}</g>;
}

function Gensets({ cx, cy, running }: { cx: number; cy: number; running: number }) {
  return (
    <g>
      {[0, 1].map((i) => {
        const x = cx - 1.6 + i * 1.9;
        const y = cy - 0.9;
        const [sx, sy] = iso([x + 1.1, y + 0.35, SLAB_H + 1.35]);
        return (
          <g key={i}>
            <Box x={x} y={y} z={SLAB_H} w={1.5} d={1.9} h={0.85} top="#5b4a40" left="#3a2e27" right="#4a3b33" />
            <Box x={x + 1.0} y={y + 0.25} z={SLAB_H + 0.85} w={0.2} d={0.2} h={0.5} top="#6b5a4f" left="#3a2e27" right="#4a3b33" />
            {i < running &&
              [0, 1, 2].map((k) => <circle key={k} cx={sx} cy={sy - 4} r={5} className="st-smoke" style={{ animationDelay: `${k * 0.6}s` }} />)}
          </g>
        );
      })}
    </g>
  );
}

function Pylon({ x, y, h = 120 }: { x: number; y: number; h?: number }) {
  const [bx, by] = iso([x, y, SLAB_H]);
  const t = by - h;
  return (
    <g stroke="var(--iso-pylon)" strokeWidth={1.3} fill="none" opacity={0.9}>
      <path d={`M${bx - 12},${by} L${bx - 2},${t} L${bx + 2},${t} L${bx + 12},${by}`} />
      <path d={`M${bx - 9},${by - 30} L${bx + 9},${by - 30} M${bx - 6},${by - 62} L${bx + 6},${by - 62}`} />
      <path d={`M${bx - 9},${by - 30} L${bx + 6},${by - 62} M${bx + 9},${by - 30} L${bx - 6},${by - 62}`} opacity={0.6} />
      <path d={`M${bx - 20},${t + 16} L${bx + 20},${t + 16} M${bx - 15},${t + 34} L${bx + 15},${t + 34}`} />
    </g>
  );
}

function Substation({ cx, cy, live }: { cx: number; cy: number; live: boolean }) {
  return (
    <g>
      <Pylon x={cx - 1.4} y={cy - 1.4} />
      <Pylon x={cx + 1.3} y={cy - 1.5} h={105} />
      <Box x={cx - 0.9} y={cy + 0.1} z={SLAB_H} w={1.1} d={1.0} h={0.7} top="#c3cad5" left="#7c8696" right="#9aa4b3" />
      <Box x={cx + 0.5} y={cy + 0.3} z={SLAB_H} w={0.9} d={1.2} h={0.55} top="#c3cad5" left="#7c8696" right="#9aa4b3" />
      {[0, 1, 2].map((i) => {
        const [bx, by] = iso([cx - 0.6 + i * 0.35, cy + 0.6, SLAB_H + 0.7]);
        return <line key={i} x1={bx} y1={by} x2={bx} y2={by - 12} stroke={live ? TEAL : 'var(--st-crit)'} strokeWidth={2} />;
      })}
    </g>
  );
}

function District({ cx, cy, litFraction, energised }: { cx: number; cy: number; litFraction: number; energised: boolean }) {
  const blocks = [
    [-1.6, -1.6, 2.4],
    [-0.3, -1.7, 3.4],
    [1.0, -1.5, 2.0],
    [-1.7, -0.3, 1.6],
    [-0.4, -0.2, 2.8],
    [0.95, -0.15, 3.0],
    [-1.6, 1.0, 1.2],
    [-0.3, 1.05, 1.9],
    [1.0, 1.0, 1.4],
  ];
  const nLit = Math.round(litFraction * blocks.length);
  return (
    <g>
      {energised && (
        <polygon
          points={pts([
            [cx - 2.2, cy - 2.2, SLAB_H + 0.01],
            [cx + 2.2, cy - 2.2, SLAB_H + 0.01],
            [cx + 2.2, cy + 2.2, SLAB_H + 0.01],
            [cx - 2.2, cy + 2.2, SLAB_H + 0.01],
          ])}
          fill={TEAL}
          opacity={0.18}
          filter="url(#isoGlow)"
        />
      )}
      {blocks.map(([dx, dy, h], i) => {
        const on = energised && i < nLit;
        const x = cx + dx;
        const y = cy + dy;
        const windows: ReactNode[] = [];
        for (let f = 0; f < Math.floor(h / 0.35); f++) {
          const z = SLAB_H + 0.2 + f * 0.35;
          windows.push(<polygon key={`a${f}`} points={pts([[x + 1.0, y + 0.12, z], [x + 1.0, y + 0.78, z], [x + 1.0, y + 0.78, z + 0.12], [x + 1.0, y + 0.12, z + 0.12]])} fill={on ? 'var(--iso-win-a)' : 'var(--iso-win-off)'} opacity={on ? 0.9 : 0.6} />);
          windows.push(<polygon key={`b${f}`} points={pts([[x + 0.12, y + 0.9, z], [x + 0.88, y + 0.9, z], [x + 0.88, y + 0.9, z + 0.12], [x + 0.12, y + 0.9, z + 0.12]])} fill={on ? 'var(--iso-win-b)' : 'var(--iso-win-off)'} opacity={on ? 0.75 : 0.6} />);
        }
        return (
          <g key={i}>
            <Box x={x} y={y} z={SLAB_H} w={1.0} d={0.9} h={h} top="#e6ebf1" left="#8f9aab" right="#b3bdca" />
            {windows}
          </g>
        );
      })}
    </g>
  );
}

function Hub({ cx, cy, mode }: { cx: number; cy: number; mode: SimState['bus']['mode'] }) {
  const [x, y] = iso([cx, cy, 0]);
  const col = mode === 'blackout' ? 'var(--st-crit)' : mode === 'islanded' ? 'var(--st-warn)' : TEAL;
  return (
    <g className="iso-hub" data-hover="hub">
      <ellipse cx={x} cy={y} rx={74} ry={40} fill={col} opacity={0.12} filter="url(#isoGlow)" />
      <ellipse cx={x} cy={y + 8} rx={52} ry={28} fill="var(--iso-hub-1)" />
      <rect x={x - 52} y={y - 12} width={104} height={20} fill="var(--iso-hub-2)" />
      <ellipse cx={x} cy={y - 12} rx={52} ry={28} fill="var(--iso-hub-3)" stroke={col} strokeOpacity={0.5} />
      <ellipse cx={x} cy={y - 14} rx={34} ry={18} fill="none" stroke={col} strokeWidth={2.5} className="iso-hub-ring" />
      <g transform={`translate(${x - 14},${y - 46})`} style={{ color: col }}>
        <circle cx={14} cy={14} r={22} fill="var(--iso-hub-4)" stroke={col} strokeWidth={2} />
        <Zap x={2} y={2} width={24} height={24} strokeWidth={2.4} />
      </g>
    </g>
  );
}

/* ── power lines ──────────────────────────────────────────────────────── */

interface Route {
  id: string;
  from: [number, number];
  to: [number, number];
  /** + means flowing from `from` to `to` */
  power: number;
  live: boolean;
  color: string;
}

function routePath(r: Route): string {
  const [x1, y1] = r.from;
  const [x2, y2] = r.to;
  // L-shaped run along the isometric axes, like cable trays
  const a = iso([x1, y1, 0.02]);
  const b = iso([x2, y1, 0.02]);
  const c = iso([x2, y2, 0.02]);
  return `M${a[0]},${a[1]} L${b[0]},${b[1]} L${c[0]},${c[1]}`;
}

function PowerLine({ r }: { r: Route }) {
  const d = routePath(r);
  const p = Math.abs(r.power);
  const active = r.live && p > 0.5;
  return (
    <g>
      <path d={d} className="iso-line-base" />
      {active && <path d={d} className="iso-line-glow" style={{ stroke: r.color }} />}
      {active && <FlowPath d={d} power={r.power} color={r.color} scale={1.35} />}
    </g>
  );
}

/** CB-01 on the line between the substation and the hub. */
function MainBreaker({ closed }: { closed: boolean }) {
  const [x, y] = iso([ISO_LAYOUT.hub[0], 2.4, 0.02]);
  return (
    <g className={`iso-breaker ${closed ? 'closed' : 'open'}`} transform={`translate(${x},${y})`} data-hover="grid">
      <circle r={15} />
      <line className="blade" x1={-8} y1={0} x2={8} y2={0} />
      <text x={-22} y={-10} textAnchor="end">
        CB-01 {closed ? 'closed' : 'open'}
      </text>
    </g>
  );
}

/* ── scene ────────────────────────────────────────────────────────────── */

export const ISO_LAYOUT = {
  hub: [6.8, 6.8] as [number, number],
  solar: [-1.2, 7.5] as [number, number],
  wind: [2.0, 2.0] as [number, number],
  grid: [7.6, -1.2] as [number, number],
  diesel: [2.9, 13.3] as [number, number],
  battery: [9.0, 12.9] as [number, number],
  district: [14.0, 5.5] as [number, number],
};

/** Project a layout point to % of the scene, for positioning HTML overlays. */
export function isoPct(p: [number, number], z = 0): { left: string; top: string } {
  const [x, y] = iso([p[0], p[1], z]);
  return { left: `${((x - VB_X) / VB_W) * 100}%`, top: `${((y - VB_Y) / VB_H) * 100}%` };
}

export function IsoPlant({ s }: { s: SimState }) {
  const nav = useNavigate();
  const L = ISO_LAYOUT;
  const f = s.flows;
  const b = s.batteries[0];
  const energised = s.bus.mode !== 'blackout';
  const runningDg = s.diesels.filter((d) => d.state === 'running').length;
  const feedersOn = s.feeders.filter((x) => !x.shed).length;
  const windRpm = s.turbines.some((t) => t.status === 'stopped') ? 0 : (s.turbines[0]?.rotorRpm ?? 0);

  const routes: Route[] = [
    { id: 'solar', from: L.solar, to: L.hub, power: f.pv, live: energised, color: SOURCE_COLORS.pv },
    { id: 'wind', from: L.wind, to: L.hub, power: f.wind, live: energised, color: SOURCE_COLORS.wind },
    { id: 'grid', from: L.grid, to: L.hub, power: s.grid.powerKW, live: s.grid.breakerClosed, color: SOURCE_COLORS.grid },
    { id: 'diesel', from: L.diesel, to: L.hub, power: f.diesel, live: runningDg > 0, color: SOURCE_COLORS.diesel },
    { id: 'battery', from: L.battery, to: L.hub, power: b.powerKW, live: energised && b.enabled, color: SOURCE_COLORS.battery },
    { id: 'district', from: L.hub, to: L.district, power: f.load, live: energised, color: TEAL },
  ];

  // faint ground grid
  const grid = useMemo(() => {
    const lines: string[] = [];
    for (let i = -6; i <= 20; i += 2) {
      const a = iso([i, -6, 0]);
      const b2 = iso([i, 20, 0]);
      const c = iso([-6, i, 0]);
      const d = iso([20, i, 0]);
      lines.push(`M${a[0]},${a[1]} L${b2[0]},${b2[1]}`, `M${c[0]},${c[1]} L${d[0]},${d[1]}`);
    }
    return lines.join(' ');
  }, []);

  // draw back-to-front (by x + y)
  const tiles: { k: number; node: ReactNode }[] = [
    {
      k: L.grid[0] + L.grid[1],
      node: (
        <Slab key="grid" hid="grid" cx={L.grid[0]} cy={L.grid[1]} active={s.grid.breakerClosed && Math.abs(s.grid.powerKW) > 0.5} onClick={() => nav('/grid')} label="Substation">
          <Substation cx={L.grid[0]} cy={L.grid[1]} live={s.grid.available} />
        </Slab>
      ),
    },
    {
      k: L.wind[0] + L.wind[1],
      node: (
        <Slab key="wind" hid="wind" cx={L.wind[0]} cy={L.wind[1]} active={f.wind > 0.5} onClick={() => nav('/wind')} label="Wind turbines">
          <IsoTurbine x={L.wind[0] - 1} y={L.wind[1] + 0.6} rpm={windRpm} />
          <IsoTurbine x={L.wind[0] + 0.9} y={L.wind[1] - 0.9} rpm={windRpm * 0.94} />
        </Slab>
      ),
    },
    {
      k: L.solar[0] + L.solar[1],
      node: (
        <Slab key="solar" hid="solar" cx={L.solar[0]} cy={L.solar[1]} active={f.pv > 0.5} onClick={() => nav('/solar')} label="Solar farm">
          <SolarField cx={L.solar[0]} cy={L.solar[1]} level={Math.min(1, f.pv / 700)} />
        </Slab>
      ),
    },
    {
      k: L.district[0] + L.district[1],
      node: (
        <Slab key="district" hid="district" cx={L.district[0]} cy={L.district[1]} size={4.6} active={energised} onClick={() => nav('/loads')} label="Load district">
          <District cx={L.district[0]} cy={L.district[1]} energised={energised} litFraction={feedersOn / s.feeders.length} />
        </Slab>
      ),
    },
    {
      k: L.diesel[0] + L.diesel[1],
      node: (
        <Slab key="diesel" hid="diesel" cx={L.diesel[0]} cy={L.diesel[1]} size={4} active={runningDg > 0} onClick={() => nav('/diesel')} label="Diesel gensets">
          <Gensets cx={L.diesel[0]} cy={L.diesel[1]} running={runningDg} />
        </Slab>
      ),
    },
    {
      k: L.battery[0] + L.battery[1],
      node: (
        <Slab key="battery" hid="battery" cx={L.battery[0]} cy={L.battery[1]} active={Math.abs(b.powerKW) > 1} onClick={() => nav('/storage')} label="Battery storage">
          <BatteryBank cx={L.battery[0]} cy={L.battery[1]} soc={b.soc} active={b.mode === 'charging'} />
        </Slab>
      ),
    },
  ].sort((a, c) => a.k - c.k);

  return (
    <svg viewBox={`${VB_X} ${VB_Y} ${VB_W} ${VB_H}`} className="iso-scene" role="img" aria-label="Isometric view of the microgrid with live power flows">
      <defs>
        <linearGradient id="isoPanel" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#c8d3e3" />
          <stop offset="0.5" stopColor="#8796ad" />
          <stop offset="1" stopColor="#5d6b82" />
        </linearGradient>
        <radialGradient id="isoVignette" cx="0.5" cy="0.45" r="0.7">
          <stop offset="0" stopColor="#162030" />
          <stop offset="1" stopColor="#070b11" />
        </radialGradient>
        <filter id="isoGlow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="10" />
        </filter>
        <filter id="lineGlow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="3.5" />
        </filter>
      </defs>
      <path d={grid} stroke="var(--iso-grid)" strokeOpacity={0.05} strokeWidth={1} fill="none" />
      {routes.map((r) => (
        <PowerLine key={r.id} r={r} />
      ))}
      <MainBreaker closed={s.grid.breakerClosed} />
      <Hub cx={L.hub[0]} cy={L.hub[1]} mode={s.bus.mode} />
      {tiles.map((t) => t.node)}
      {/* anchor dots where cards attach */}
      {(['solar', 'wind', 'grid', 'diesel', 'battery', 'district'] as const).map((k) => {
        const [x, y] = iso([L[k][0], L[k][1], SLAB_H]);
        return <circle key={k} cx={x} cy={y} r={4} fill={TEAL} className="iso-anchor" />;
      })}
      {!energised && <rect x={VB_X} y={VB_Y} width={VB_W} height={VB_H} fill="#000" opacity={0.3} />}
      <text x={VB_X + VB_W / 2} y={VB_Y + VB_H - 14} textAnchor="middle" className="iso-caption">
        {fmt(s.bus.frequency, 2)} Hz · {fmt(s.bus.voltagePu * 415)} V · main bus {s.bus.mode}
      </text>
    </svg>
  );
}
