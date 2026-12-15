import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import type { SimState } from '@/sim/types';
import { SOURCE_COLORS } from '@/utils/colors';
import { fmt } from '@/utils/format';
import './diagram.css';
import { FlowArrow, flowDuration } from './FlowArrow';

const BUS_Y = 280;
const NODE_Y = 70;
const NODE_W = 150;
const NODE_H = 78;

/** Animated power-flow conductor. Positive power flows from (x1,y1) to (x2,y2). */
function Flow({ x1, y1, x2, y2, power, color, energised = true, arrowY }: { x1: number; y1: number; x2: number; y2: number; power: number; color: string; energised?: boolean; arrowY: number }) {
  const p = Math.abs(power);
  const active = energised && p > 0.5;
  const dur = flowDuration(p);
  const width = 2 + Math.min(4, p / 120);
  const d = power >= 0 ? `M${x1},${y1} L${x2},${y2}` : `M${x2},${y2} L${x1},${y1}`;
  return (
    <g>
      <path d={`M${x1},${y1} L${x2},${y2}`} className={`wire ${energised ? '' : 'dead'}`} />
      {active && (
        <path
          d={d}
          className="flow"
          stroke={color}
          strokeWidth={width}
          style={{ animationDuration: `${dur}s` }}
        />
      )}
      {active && <FlowArrow x={x1} y={arrowY} down={(power >= 0) === y2 > y1} color={color} power={p} />}
    </g>
  );
}

function Breaker({ x, y, closed, label }: { x: number; y: number; closed: boolean; label: string }) {
  return (
    <g className={`breaker ${closed ? 'closed' : 'open'}`} transform={`translate(${x},${y})`}>
      <rect x={-9} y={-9} width={18} height={18} rx={3} />
      {closed ? <line x1={0} y1={-6} x2={0} y2={6} /> : <line x1={-5} y1={-6} x2={5} y2={5} />}
      <text x={14} y={4} className="tag">
        {label}
      </text>
    </g>
  );
}

function TransformerSymbol({ x, y, label }: { x: number; y: number; label: string }) {
  return (
    <g className="xfmr" transform={`translate(${x},${y})`}>
      <circle cx={0} cy={-7} r={9} />
      <circle cx={0} cy={7} r={9} />
      <text x={16} y={4} className="tag">
        {label}
      </text>
    </g>
  );
}

function ConverterSymbol({ x, y, label, kind }: { x: number; y: number; label: string; kind: 'dcac' | 'acac' }) {
  return (
    <g className="conv" transform={`translate(${x},${y})`}>
      <rect x={-12} y={-12} width={24} height={24} rx={4} />
      <line x1={-12} y1={12} x2={12} y2={-12} />
      <text x={-7} y={-1} className="sym">
        {kind === 'dcac' ? '=' : '~'}
      </text>
      <text x={2} y={9} className="sym">
        ~
      </text>
      <text x={18} y={4} className="tag">
        {label}
      </text>
    </g>
  );
}

interface NodeProps {
  x: number;
  y: number;
  color: string;
  title: string;
  value: string;
  sub: string;
  icon: ReactNode;
  state?: 'on' | 'off' | 'alert';
  to?: string;
  w?: number;
}

function Node({ x, y, color, title, value, sub, icon, state = 'on', to, w = NODE_W }: NodeProps) {
  const nav = useNavigate();
  return (
    <g
      className={`node ${state} ${to ? 'link' : ''}`}
      transform={`translate(${x - w / 2},${y})`}
      onClick={to ? () => nav(to) : undefined}
      role={to ? 'link' : undefined}
      tabIndex={to ? 0 : undefined}
      onKeyDown={to ? (e) => e.key === 'Enter' && nav(to) : undefined}
    >
      <rect width={w} height={NODE_H} rx={12} className="node-bg" />
      <rect width={4} height={NODE_H - 24} x={0} y={12} rx={2} fill={color} />
      <g transform="translate(14,14)" style={{ color }}>
        {icon}
      </g>
      <text x={38} y={26} className="node-title">
        {title}
      </text>
      <text x={14} y={52} className="node-value">
        {value}
      </text>
      <text x={14} y={68} className="node-sub">
        {sub}
      </text>
    </g>
  );
}

/* tiny inline icons (SVG paths so they render inside the diagram) */
const I = {
  sun: (
    <g fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
      <circle cx={9} cy={9} r={4} />
      <path d="M9 1v2M9 15v2M1 9h2M15 9h2M3.3 3.3l1.4 1.4M13.3 13.3l1.4 1.4M3.3 14.7l1.4-1.4M13.3 4.7l1.4-1.4" />
    </g>
  ),
  wind: (
    <g fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
      <path d="M1 6h10a3 3 0 1 0-3-3M1 10h14a3 3 0 1 1-3 3M1 14h6" />
    </g>
  ),
  grid: (
    <g fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round">
      <path d="M9 1 4 17M9 1l5 16M5 8h8M3.5 13h11M9 1 2 5M9 1l7 4" />
    </g>
  ),
  batt: (
    <g fill="none" stroke="currentColor" strokeWidth={2}>
      <rect x={1} y={4} width={14} height={10} rx={2} />
      <path d="M17 7v4" strokeLinecap="round" />
    </g>
  ),
  fuel: (
    <g fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round">
      <rect x={1} y={4} width={16} height={11} rx={2} />
      <path d="M5 4V1h8v3M5 10h8M9 7v6" />
    </g>
  ),
  load: (
    <g fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round">
      <path d="M2 17V8l7-6 7 6v9zM7 17v-5h4v5" />
    </g>
  ),
};

export function SingleLineDiagram({ s }: { s: SimState }) {
  const f = s.flows;
  const b = s.batteries[0];
  const energised = s.bus.mode !== 'blackout';
  const runningDg = s.diesels.filter((d) => d.state === 'running').length;
  const startingDg = s.diesels.some((d) => d.state === 'starting');
  const busColor =
    s.bus.mode === 'blackout'
      ? 'var(--st-crit)'
      : s.bus.mode === 'islanded'
        ? s.bus.formingSource === 'diesel'
          ? SOURCE_COLORS.diesel
          : SOURCE_COLORS.battery
        : 'var(--bus-idle)';
  const pvKWp = s.pvArrays.reduce((a, p) => a + p.ratedKWp, 0);
  const windKW = s.turbines.reduce((a, t) => a + t.ratedKW, 0);
  const gridX = 110;
  const pvX = 310;
  const windX = 500;
  const dgX = 690;
  const bessX = 885;
  const loadX = 500;
  const loadY = 420;

  const shed = s.feeders.filter((x) => x.shed).length;

  return (
    <>
    <p className="swipe-hint">Swipe sideways to see the whole diagram</p>
    <div className="sld-wrap">
    <svg viewBox="20 52 960 466" className="sld" role="img" aria-label="Single-line diagram of the microgrid with live power flows">
      <defs>
        <pattern id="hatch" width="6" height="6" patternTransform="rotate(45)" patternUnits="userSpaceOnUse">
          <line x1="0" y1="0" x2="0" y2="6" stroke="var(--st-crit)" strokeWidth="2" opacity="0.5" />
        </pattern>
      </defs>

      {/* conductors */}
      <Flow x1={gridX} y1={NODE_Y + NODE_H} x2={gridX} y2={BUS_Y} power={s.grid.powerKW} color={SOURCE_COLORS.grid} energised={s.grid.breakerClosed} arrowY={262} />
      <Flow x1={pvX} y1={NODE_Y + NODE_H} x2={pvX} y2={BUS_Y} power={f.pv} color={SOURCE_COLORS.pv} energised={energised} arrowY={244} />
      <Flow x1={windX} y1={NODE_Y + NODE_H} x2={windX} y2={BUS_Y} power={f.wind} color={SOURCE_COLORS.wind} energised={energised} arrowY={244} />
      <Flow x1={dgX} y1={NODE_Y + NODE_H} x2={dgX} y2={BUS_Y} power={f.diesel} color={SOURCE_COLORS.diesel} energised={runningDg > 0} arrowY={244} />
      <Flow x1={bessX} y1={NODE_Y + NODE_H} x2={bessX} y2={BUS_Y} power={b.powerKW} color={SOURCE_COLORS.battery} energised={energised && b.enabled} arrowY={244} />
      <Flow x1={loadX} y1={BUS_Y} x2={loadX} y2={loadY} power={f.load} color={SOURCE_COLORS.load} energised={energised} arrowY={310} />

      {/* equipment symbols on the conductors */}
      <TransformerSymbol x={gridX} y={186} label="TX-01 11/0.415 kV" />
      <Breaker x={gridX} y={236} closed={s.grid.breakerClosed} label="CB-01" />
      <ConverterSymbol x={pvX} y={196} label="INV-01…03" kind="dcac" />
      <ConverterSymbol x={windX} y={196} label="Full converter" kind="acac" />
      <Breaker x={dgX} y={206} closed={runningDg > 0} label={`GCB ×${runningDg}`} />
      <ConverterSymbol x={bessX} y={196} label="PCS" kind="dcac" />
      <TransformerSymbol x={loadX} y={354} label="TX-03 Dist." />

      {/* AC bus */}
      <g className={`bus ${s.bus.mode}`}>
        <rect x={50} y={BUS_Y - 5} width={900} height={10} rx={5} fill={energised ? busColor : 'url(#hatch)'} />
        <text x={56} y={BUS_Y + 26} className="bus-label">
          0.415 kV MAIN AC BUS
        </text>
        <text x={944} y={BUS_Y + 26} textAnchor="end" className="bus-label mono">
          {energised ? `${s.bus.frequency.toFixed(2)} Hz · ${(s.bus.voltagePu * 415).toFixed(0)} V` : 'DE-ENERGISED'}
        </text>
      </g>

      {/* nodes */}
      <Node
        x={gridX}
        y={NODE_Y}
        color={SOURCE_COLORS.grid}
        title="Utility grid"
        value={s.grid.breakerClosed ? `${fmt(Math.abs(s.grid.powerKW))} kW` : s.grid.available ? 'Resync…' : 'OUTAGE'}
        sub={!s.grid.available ? 'Breaker open · islanded' : s.grid.powerKW >= 0 ? 'Importing' : 'Exporting'}
        icon={I.grid}
        state={!s.grid.available ? 'alert' : s.grid.breakerClosed ? 'on' : 'off'}
        to="/grid"
      />
      <Node
        x={pvX}
        y={NODE_Y}
        color={SOURCE_COLORS.pv}
        title="Solar PV"
        value={`${fmt(f.pv)} kW`}
        sub={`${fmt(s.weather.irradiance)} W/m² · ${pvKWp} kWp`}
        icon={I.sun}
        state={f.pv > 0.5 ? 'on' : 'off'}
        to="/solar"
      />
      <Node
        x={windX}
        y={NODE_Y}
        color={SOURCE_COLORS.wind}
        title="Wind"
        value={`${fmt(f.wind)} kW`}
        sub={`${s.weather.windSpeed.toFixed(1)} m/s · ${windKW} kW`}
        icon={I.wind}
        state={s.turbines.some((t) => t.status === 'stopped') ? 'alert' : f.wind > 0.5 ? 'on' : 'off'}
        to="/wind"
      />
      <Node
        x={dgX}
        y={NODE_Y}
        color={SOURCE_COLORS.diesel}
        title="Diesel gensets"
        value={runningDg ? `${fmt(f.diesel)} kW` : startingDg ? 'Starting…' : 'Standby'}
        sub={`${runningDg}/${s.diesels.length} running · auto`}
        icon={I.fuel}
        state={runningDg ? 'on' : startingDg ? 'alert' : 'off'}
        to="/diesel"
      />
      <Node
        x={bessX}
        y={NODE_Y}
        color={SOURCE_COLORS.battery}
        title="BESS"
        value={`${fmt(Math.abs(b.powerKW))} kW`}
        sub={`SoC ${(b.soc * 100).toFixed(1)} % · ${b.mode === 'charging' ? 'chg' : b.mode === 'discharging' ? 'dis' : 'idle'}`}
        icon={I.batt}
        state={!b.enabled ? 'off' : 'on'}
        to="/storage"
        w={148}
      />
      <Node
        x={loadX}
        y={loadY + 8}
        w={240}
        color={SOURCE_COLORS.load}
        title="Load centre · 6 feeders"
        value={`${fmt(f.load)} kW served`}
        sub={
          !energised
            ? 'All feeders de-energised'
            : shed
              ? `${shed} feeder${shed > 1 ? 's' : ''} shed · ${fmt(f.unserved)} kW unserved`
              : `All feeders supplied · demand ${fmt(f.demand)} kW`
        }
        icon={I.load}
        state={!energised ? 'alert' : shed ? 'alert' : 'on'}
        to="/loads"
      />

      {/* battery SoC gauge inside the BESS node */}
      <g transform={`translate(${bessX + 40},${NODE_Y + 12})`}>
        <rect width={22} height={52} rx={4} className="soc-shell" />
        <rect
          x={3}
          y={3 + 46 * (1 - b.soc)}
          width={16}
          height={46 * b.soc}
          rx={2}
          fill={b.soc < s.controls.reserveSoc ? 'var(--st-warn)' : SOURCE_COLORS.battery}
        />
      </g>

      {/* curtailment marker */}
      {f.curtailed > 1 && (
        <g transform={`translate(${(pvX + windX) / 2},${NODE_Y + NODE_H + 30})`}>
          <rect x={-58} y={-12} width={116} height={22} rx={11} className="curtail" />
          <text textAnchor="middle" y={3} className="curtail-text">
            Curtailing {fmt(f.curtailed)} kW
          </text>
        </g>
      )}
      {/* operating mode */}
      <g transform="translate(944,470)">
        <text textAnchor="end" className="mode-label">
          {s.bus.mode === 'grid-connected'
            ? 'GRID-CONNECTED · grid sets V/f'
            : s.bus.mode === 'islanded'
              ? `ISLANDED · ${s.bus.formingSource === 'battery' ? 'BESS' : 'diesel'} grid-forming`
              : 'BLACKOUT · awaiting black start'}
        </text>
      </g>
    </svg>
    </div>
    </>
  );
}
