import type { KeyboardEvent, ReactNode } from 'react';
import { FlowPath } from '@/components/flow/FlowPath';
import { useRotor } from '@/components/site/useRotor';
import { SITE } from '@/sim/config';
import { lineCurrent } from '@/sim/models/reactive';
import type { SimState } from '@/sim/types';
import { SOURCE_COLORS } from '@/utils/colors';
import { fmt } from '@/utils/format';
import type { PartId } from './parts';
import './network.css';

export type ColorMode = 'source' | 'voltage';
export type Measure = 'power' | 'current';

export const VOLTAGE_COLORS = { v33: 'var(--v-33)', v11: 'var(--v-11)', v04: 'var(--v-04)', dc: 'var(--v-dc)' } as const;

/* ── layout ───────────────────────────────────────────────────────────── */
export const NET_W = 1180;
export const NET_H = 690;
const TILE_Y = 24;
const TILE_H = 64;
const LV_Y = 212; // renewables and generator boards
const RING_Y = 348;
const LOAD_Y = 492;
const FEED_Y = 578;
const GRID_X = 92;
const BESS_X = 806;
const LOAD_X = 620;

const spread = (n: number, a: number, b: number) => Array.from({ length: n }, (_, i) => (n === 1 ? (a + b) / 2 : a + ((b - a) * i) / (n - 1)));
const feederX = (i: number) => 300 + i * 158;

interface Ctx {
  selected?: PartId | null;
  onSelect?: (id: PartId) => void;
}

/** Clickable group with a highlight frame. */
function Part({ id, x, y, w, h, label, ctx, className = '', children }: { id: PartId; x: number; y: number; w: number; h: number; label: string; ctx: Ctx; className?: string; children: ReactNode }) {
  const pick = () => ctx.onSelect?.(id);
  return (
    <g
      className={`nw-part ${ctx.selected === id ? 'selected' : ''} ${className}`}
      data-part={id}
      role="button"
      tabIndex={0}
      aria-label={label}
      onClick={pick}
      onKeyDown={(e: KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          pick();
        }
      }}
    >
      <rect className="nw-hit" x={x} y={y} width={w} height={h} rx={9} />
      {children}
    </g>
  );
}

function Wire({ d, color, live, power, flowColor }: { d: string; color: string; live: boolean; power: number; flowColor: string }) {
  return (
    <g>
      <path d={d} className={`nw-wire ${live ? '' : 'dead'}`} stroke={live ? color : undefined} />
      {live && <FlowPath d={d} power={power} color={flowColor} />}
    </g>
  );
}

function Breaker({ x, y, closed, tripped, tag, side = 1 }: { x: number; y: number; closed: boolean; tripped?: boolean; tag?: string; side?: 1 | -1 }) {
  return (
    <g className={`nw-breaker ${closed ? 'closed' : 'open'} ${tripped ? 'tripped' : ''}`} transform={`translate(${x},${y})`}>
      <rect x={-9} y={-11} width={18} height={22} rx={3} />
      <circle cy={-8} r={1.8} />
      <circle cy={8} r={1.8} />
      <line className="blade" x1={0} y1={8} x2={0} y2={-8} />
      {tag && (
        <text x={side * 14} y={4} textAnchor={side > 0 ? 'start' : 'end'} className="nw-tag">
          {tag}
        </text>
      )}
    </g>
  );
}

function Xfmr({ x, y, top, bottom, tag, detail, side = 1 }: { x: number; y: number; top: string; bottom: string; tag: string; detail: string; side?: 1 | -1 }) {
  const anchor = side > 0 ? 'start' : 'end';
  return (
    <g transform={`translate(${x},${y})`} className="nw-xfmr">
      <circle cy={-8} r={12} stroke={top} />
      <circle cy={8} r={12} stroke={bottom} />
      <text x={side * 19} y={-2} textAnchor={anchor} className="nw-tag strong">
        {tag}
      </text>
      <text x={side * 19} y={12} textAnchor={anchor} className="nw-tag">
        {detail}
      </text>
    </g>
  );
}

function Converter({ x, y, from, to, on, fault }: { x: number; y: number; from: string; to: string; on: boolean; fault?: boolean }) {
  return (
    <g transform={`translate(${x},${y})`} className={`nw-conv ${on ? 'on' : ''} ${fault ? 'fault' : ''}`}>
      <rect x={-13} y={-13} width={26} height={26} rx={5} />
      <line x1={-13} y1={13} x2={13} y2={-13} />
      <text x={-6.5} y={-1} textAnchor="middle">
        {from}
      </text>
      <text x={6} y={10} textAnchor="middle">
        {to}
      </text>
    </g>
  );
}

function Tile({ x, y, w = 86, h = TILE_H, color, title, value, sub, state, icon }: { x: number; y: number; w?: number; h?: number; color: string; title: string; value: string; sub: string; state: 'on' | 'idle' | 'alert' | 'off'; icon?: ReactNode }) {
  return (
    <g transform={`translate(${x - w / 2},${y})`} className={`nw-tile ${state}`}>
      <rect width={w} height={h} rx={9} className="nw-tile-bg" />
      <rect x={10} y={0} width={w - 20} height={3} rx={1.5} fill={color} opacity={state === 'off' ? 0.35 : 1} />
      {icon && (
        <g transform={`translate(${w - 24},8)`} style={{ color }}>
          {icon}
        </g>
      )}
      <text x={9} y={20} className="nw-title">
        {title}
      </text>
      <text x={9} y={39} className="nw-value">
        {value}
      </text>
      <text x={9} y={54} className="nw-sub">
        {sub}
      </text>
    </g>
  );
}

function RotorIcon({ rpm }: { rpm: number }) {
  const ref = useRotor<SVGGElement>(rpm, (el, deg) => el.setAttribute('transform', `rotate(${deg.toFixed(1)})`));
  return (
    <g transform="translate(8,8)">
      <g ref={ref}>
        {[0, 120, 240].map((a) => (
          <path key={a} d="M0,0 C1.6,-2 1.4,-6 0,-9 C-1.2,-6 -1.2,-2 0,0Z" fill="currentColor" transform={`rotate(${a})`} />
        ))}
      </g>
    </g>
  );
}

/** Power along a busbar: the running sum of everything injected to the left of each segment. */
function Bus({ y, from, to, taps, color, live, flowColor }: { y: number; from: number; to: number; taps: { x: number; inject: number }[]; color: string; live: boolean; flowColor: string }) {
  const order = [...taps].sort((a, b) => a.x - b.x);
  let sum = 0;
  return (
    <g>
      <rect x={from} y={y - 4} width={to - from} height={8} rx={4} className={`nw-bus ${live ? '' : 'dead'}`} fill={live ? color : undefined} />
      {live &&
        order.slice(0, -1).map((t, i) => {
          sum += t.inject;
          return <FlowPath key={i} d={`M${t.x},${y} L${order[i + 1].x},${y}`} power={sum} color={flowColor} />;
        })}
    </g>
  );
}

export function PowerNetwork({
  s,
  colorBy = 'source',
  measure = 'power',
  selected,
  onSelect,
}: {
  s: SimState;
  colorBy?: ColorMode;
  measure?: Measure;
  selected?: PartId | null;
  onSelect?: (id: PartId) => void;
}) {
  const ctx: Ctx = { selected, onSelect };
  const f = s.flows;
  const b = s.batteries[0];
  const g = s.grid;
  const live = s.bus.mode !== 'blackout';
  const pu = s.bus.voltagePu;
  const lvKV = Math.max(0.01, SITE.nominalVoltageKV * pu);
  const byV = colorBy === 'voltage';
  const V = VOLTAGE_COLORS;
  const flow = (source: string) => (byV ? 'var(--flow-mark)' : source);
  const wire = (v: string) => (byV ? v : 'var(--border-strong)');
  const busC = (v: string) => (byV ? v : 'var(--bus-idle)');

  const pvX = spread(s.pvArrays.length, 232, 420);
  const wtX = spread(s.turbines.length, s.turbines.length > 1 ? 526 : 570, s.turbines.length > 1 ? 676 : 570);
  const wtW = s.turbines.length > 2 ? Math.min(86, 150 / (s.turbines.length - 1) - 6) : 86;
  const renX = 454;
  const dgX = spread(s.diesels.length, s.diesels.length > 1 ? 950 : 1020, s.diesels.length > 1 ? 1100 : 1020);
  const dgW = s.diesels.length > 2 ? Math.min(92, 150 / (s.diesels.length - 1) - 6) : 92;
  const genX = 1025;
  const running = s.diesels.filter((d) => d.state === 'running');
  const genLive = running.length > 0;
  const tx = (id: string) => s.transformers.find((t) => t.id === id)!;
  const reading = (p: number, q: number, kv: number) => (measure === 'power' ? `${fmt(Math.abs(p))} kW` : `${fmt(lineCurrent(p, q, kv), kv > 1 ? 1 : 0)} A`);
  const txDetail = (id: string) => {
    const t = tx(id);
    return t.status === 'offline' ? 'no voltage' : `${reading(t.powerKW, t.kvar, Math.max(t.primaryKV, t.secondaryKV))} · ${fmt(t.loadingPct)} %`;
  };
  // DC power that is really drawn: a held-back or stopped inverter leaves the rest in the panels
  const dcOf = (i: number) => (live && s.inverters[i].efficiency > 0 ? Math.min(s.pvArrays[i].dcPowerKW, s.inverters[i].acOutKW / s.inverters[i].efficiency) : 0);
  const renewables = f.pv + f.wind;
  const bessLive = live && b.enabled && b.status !== 'fault';

  return (
    <svg viewBox={`0 0 ${NET_W} ${NET_H}`} className={`nw ${byV ? 'by-voltage' : 'by-source'}`} role="group" aria-label="Single-line diagram of the power network with live power flows">
      {/* ── conductors ── */}
      <Wire d={`M${GRID_X},${TILE_Y + TILE_H} V232`} color={wire(V.v33)} live={g.available} power={g.breakerClosed ? g.powerKW : 0} flowColor={flow(SOURCE_COLORS.grid)} />
      <Wire d={`M${GRID_X},248 V${RING_Y}`} color={wire(V.v11)} live={g.breakerClosed} power={g.powerKW} flowColor={flow(SOURCE_COLORS.grid)} />
      {s.pvArrays.map((a, i) => {
        const inv = s.inverters[i];
        return (
          <g key={a.id}>
            <Wire d={`M${pvX[i]},${TILE_Y + TILE_H} V122`} color={wire(V.dc)} live={a.dcPowerKW > 0.5} power={dcOf(i)} flowColor={flow(SOURCE_COLORS.pv)} />
            <Wire d={`M${pvX[i]},122 V${LV_Y}`} color={wire(V.v04)} live={live && inv.enabled && inv.status !== 'fault'} power={live ? inv.acOutKW : 0} flowColor={flow(SOURCE_COLORS.pv)} />
          </g>
        );
      })}
      {s.turbines.map((t, i) => (
        <Wire key={t.id} d={`M${wtX[i]},${TILE_Y + TILE_H} V${LV_Y}`} color={wire(V.v04)} live={live && t.enabled && t.status !== 'fault'} power={live ? t.powerKW : 0} flowColor={flow(SOURCE_COLORS.wind)} />
      ))}
      <Wire d={`M${renX},${LV_Y} V256`} color={wire(V.v04)} live={live} power={renewables} flowColor={flow(SOURCE_COLORS.wind)} />
      <Wire d={`M${renX},272 V${RING_Y}`} color={wire(V.v11)} live={live} power={renewables} flowColor={flow(SOURCE_COLORS.wind)} />
      <Wire d={`M${BESS_X},${TILE_Y + TILE_H + 12} V140`} color={wire(V.dc)} live={b.enabled && b.status !== 'fault'} power={live ? b.powerKW : 0} flowColor={flow(SOURCE_COLORS.battery)} />
      <Wire d={`M${BESS_X},140 V256`} color={wire(V.v04)} live={bessLive} power={b.powerKW} flowColor={flow(SOURCE_COLORS.battery)} />
      <Wire d={`M${BESS_X},272 V${RING_Y}`} color={wire(V.v11)} live={live} power={b.powerKW} flowColor={flow(SOURCE_COLORS.battery)} />
      {s.diesels.map((d, i) => (
        <Wire key={d.id} d={`M${dgX[i]},${TILE_Y + TILE_H} V${LV_Y}`} color={wire(V.v04)} live={d.state === 'running'} power={d.powerKW} flowColor={flow(SOURCE_COLORS.diesel)} />
      ))}
      <Wire d={`M${genX},${LV_Y} V256`} color={wire(V.v04)} live={genLive} power={f.diesel} flowColor={flow(SOURCE_COLORS.diesel)} />
      <Wire d={`M${genX},272 V${RING_Y}`} color={wire(V.v11)} live={genLive} power={f.diesel} flowColor={flow(SOURCE_COLORS.diesel)} />
      <Wire d={`M${LOAD_X},${RING_Y} V412`} color={wire(V.v11)} live={live} power={f.load} flowColor={flow(SOURCE_COLORS.load)} />
      <Wire d={`M${LOAD_X},428 V${LOAD_Y}`} color={wire(V.v04)} live={live} power={f.load} flowColor={flow(SOURCE_COLORS.load)} />
      <Wire d={`M150,${LOAD_Y} V${FEED_Y}`} color={wire(V.v04)} live={live && s.reactive.capacitor > 0} power={0} flowColor={flow(SOURCE_COLORS.load)} />
      {s.feeders.map((x, i) => (
        <Wire key={x.id} d={`M${feederX(i)},${LOAD_Y} V${FEED_Y}`} color={wire(V.v04)} live={live && x.breaker === 'closed' && !x.shed} power={x.servedKW} flowColor={flow(SOURCE_COLORS.load)} />
      ))}

      {/* ── busbars ── */}
      <Part id="collector" x={186} y={LV_Y - 13} w={538} h={26} label="Renewables board, 415 V" ctx={ctx}>
        <Bus
          y={LV_Y}
          from={196}
          to={714}
          color={busC(V.v04)}
          live={live}
          flowColor={flow(SOURCE_COLORS.wind)}
          taps={[...s.inverters.map((x, i) => ({ x: pvX[i], inject: x.acOutKW })), ...s.turbines.map((x, i) => ({ x: wtX[i], inject: x.powerKW })), { x: renX, inject: -renewables }]}
        />
        <text x={196} y={LV_Y + 20} className="nw-bus-label">
          415 V RENEWABLES BOARD
        </text>
      </Part>
      <Bus y={LV_Y} from={920} to={1130} color={busC(V.v04)} live={genLive} flowColor={flow(SOURCE_COLORS.diesel)} taps={[...s.diesels.map((d, i) => ({ x: dgX[i], inject: d.powerKW })), { x: genX, inject: -f.diesel }]} />
      <text x={1040} y={LV_Y + 20} className="nw-bus-label">
        415 V GENERATORS
      </text>
      <Part id="ring" x={36} y={RING_Y - 14} w={1108} h={50} label="11 kV site ring" ctx={ctx}>
        <Bus
          y={RING_Y}
          from={46}
          to={1134}
          color={live ? (byV ? V.v11 : s.bus.mode === 'islanded' ? SOURCE_COLORS[s.bus.formingSource === 'diesel' ? 'diesel' : 'battery'] : 'var(--bus-idle)') : 'var(--st-crit)'}
          live={live}
          flowColor={byV ? 'var(--flow-mark)' : 'var(--flow-mark)'}
          taps={[
            { x: GRID_X, inject: g.breakerClosed ? g.powerKW : 0 },
            { x: renX, inject: renewables },
            { x: LOAD_X, inject: -f.load },
            { x: BESS_X, inject: b.powerKW },
            { x: genX, inject: f.diesel },
          ]}
        />
        <text x={150} y={RING_Y + 24} className="nw-bus-label">
          11 kV SITE RING
        </text>
        <text x={1134} y={RING_Y + 24} textAnchor="end" className={`nw-bus-live ${live ? '' : 'crit'}`}>
          {live ? `${(pu * SITE.mediumKV).toFixed(2)} kV · ${s.bus.frequency.toFixed(2)} Hz` : 'NO VOLTAGE'}
        </text>
      </Part>
      <Part id="loadbus" x={90} y={LOAD_Y - 32} w={300} h={44} label="415 V load board" ctx={ctx}>
        <text x={104} y={LOAD_Y - 15} className="nw-bus-label">
          415 V LOAD BOARD
        </text>
        <text x={228} y={LOAD_Y - 15} className={`nw-bus-live ${live ? '' : 'crit'}`}>
          {live ? `${fmt(lvKV * 1000)} V · pf ${s.reactive.powerFactor.toFixed(2)}` : 'NO VOLTAGE'}
        </text>
      </Part>
      <Bus
        y={LOAD_Y}
        from={100}
        to={1140}
        color={busC(V.v04)}
        live={live}
        flowColor={flow(SOURCE_COLORS.load)}
        taps={[{ x: LOAD_X, inject: f.load }, ...s.feeders.map((x, i) => ({ x: feederX(i), inject: -x.servedKW }))]}
      />

      {/* ── utility ── */}
      <Part id="utility" x={GRID_X - 62} y={TILE_Y - 8} w={124} h={TILE_H + 14} label="Utility 33 kV line" ctx={ctx}>
        <Tile
          x={GRID_X}
          y={TILE_Y}
          w={112}
          color={SOURCE_COLORS.grid}
          title="Utility 33 kV"
          value={!g.available ? 'OUTAGE' : !g.breakerClosed ? 'Standby' : reading(g.powerKW, g.kvar, 33)}
          sub={!g.available ? 'no voltage' : !g.breakerClosed ? 'breaker open' : g.powerKW > 0.5 ? 'importing' : g.powerKW < -0.5 ? 'exporting' : 'balanced'}
          state={!g.available ? 'alert' : g.breakerClosed ? 'on' : 'idle'}
        />
      </Part>
      <Part id="tx-1" x={GRID_X - 20} y={214} w={130} h={52} label="Transformer TX-01, 33 to 11 kV" ctx={ctx}>
        <Xfmr x={GRID_X} y={240} top={byV ? V.v33 : 'var(--text-secondary)'} bottom={byV ? V.v11 : 'var(--text-secondary)'} tag="TX-01" detail={txDetail('tx-1')} />
      </Part>
      <Part id="cb-1" x={GRID_X - 16} y={286} w={86} h={36} label={`Main breaker CB-01, ${g.breakerClosed ? 'closed' : 'open'}`} ctx={ctx}>
        <Breaker x={GRID_X} y={304} closed={g.breakerClosed} tripped={!g.available} tag="CB-01" />
      </Part>

      {/* ── solar ── */}
      {s.pvArrays.map((a, i) => {
        const inv = s.inverters[i];
        return (
          <g key={a.id}>
            <Part id={a.id} x={pvX[i] - 47} y={TILE_Y - 6} w={94} h={TILE_H + 10} label={a.name} ctx={ctx}>
              <Tile
                x={pvX[i]}
                y={TILE_Y}
                color={SOURCE_COLORS.pv}
                title={`PV ${'ABC'[i] ?? i + 1}`}
                value={measure === 'power' ? `${fmt(dcOf(i))} kW` : `${fmt((dcOf(i) * 1000) / 750)} A`}
                sub={`${fmt(a.ratedKWp)} kWp · DC`}
                state={!a.enabled ? 'off' : a.dcPowerKW > 0.5 ? 'on' : 'idle'}
                icon={
                  <g fill="none" stroke="currentColor" strokeWidth={1.3}>
                    <path d="M3,14 L6,3 H18 L15,14 Z M9.5,3 L6.8,14 M13.8,3 L11,14 M4.6,8.5 H16.6" opacity={0.45 + 0.55 * Math.min(1, a.dcPowerKW / a.ratedKWp)} />
                  </g>
                }
              />
            </Part>
            <Part id={inv.id} x={pvX[i] - 18} y={118} w={88} h={36} label={inv.name} ctx={ctx}>
              <Converter x={pvX[i]} y={136} from="=" to="~" on={inv.acOutKW > 0.5} fault={inv.status === 'fault'} />
              <text x={pvX[i] + 18} y={133} className="nw-tag strong">
                {inv.id.toUpperCase()}
              </text>
              <text x={pvX[i] + 18} y={146} className={`nw-tag ${inv.status === 'fault' ? 'crit' : ''}`}>
                {inv.status === 'fault' ? 'TRIP' : reading(live ? inv.acOutKW : 0, 0, lvKV)}
              </text>
            </Part>
          </g>
        );
      })}

      {/* ── wind ── */}
      {s.turbines.map((t, i) => (
        <Part key={t.id} id={t.id} x={wtX[i] - wtW / 2 - 4} y={TILE_Y - 6} w={wtW + 8} h={134} label={t.name} ctx={ctx}>
          <Tile
            x={wtX[i]}
            y={TILE_Y}
            w={wtW}
            color={SOURCE_COLORS.wind}
            title={`Wind ${i + 1}`}
            value={t.status === 'fault' ? 'TRIP' : t.status === 'stopped' ? 'PARKED' : reading(live ? t.powerKW : 0, 0, lvKV)}
            sub={`${t.windSpeed.toFixed(1)} m/s`}
            state={t.status === 'fault' || t.status === 'stopped' ? 'alert' : !t.enabled ? 'off' : t.powerKW > 0.5 ? 'on' : 'idle'}
            icon={wtW > 70 ? <RotorIcon rpm={t.status === 'online' || t.status === 'curtailed' ? t.rotorRpm : 0} /> : undefined}
          />
          <Converter x={wtX[i]} y={136} from="~" to="~" on={live && t.powerKW > 0.5} fault={t.status === 'fault'} />
        </Part>
      ))}
      <Part id="tx-2" x={renX - 20} y={238} w={134} h={52} label="Transformer TX-02, 415 V to 11 kV" ctx={ctx}>
        <Xfmr x={renX} y={264} top={byV ? V.v04 : 'var(--text-secondary)'} bottom={byV ? V.v11 : 'var(--text-secondary)'} tag="TX-02" detail={txDetail('tx-2')} />
      </Part>
      <Breaker x={renX} y={316} closed={live} tag="CB-02" />

      {/* ── battery ── */}
      <Part id="bess" x={BESS_X - 64} y={TILE_Y - 6} w={166} h={156} label="Battery storage" ctx={ctx}>
        <Tile
          x={BESS_X}
          y={TILE_Y}
          w={118}
          h={TILE_H + 14}
          color={SOURCE_COLORS.battery}
          title="Battery"
          value={b.status === 'fault' ? 'TRIP' : !b.enabled ? 'Off' : reading(b.powerKW, 0, lvKV)}
          sub={b.mode === 'charging' ? 'charging' : b.mode === 'discharging' ? 'discharging' : 'idle'}
          state={b.status === 'fault' ? 'alert' : !b.enabled ? 'off' : b.mode === 'idle' ? 'idle' : 'on'}
        />
        <g transform={`translate(${BESS_X - 50},${TILE_Y + 62})`}>
          <rect width={98} height={9} rx={3} className="nw-soc-shell" />
          <rect x={1.5} y={1.5} width={95 * b.soc} height={6} rx={2} fill={b.soc < s.controls.reserveSoc ? 'var(--st-warn)' : SOURCE_COLORS.battery} className="nw-soc" />
          <line x1={95 * s.controls.reserveSoc} x2={95 * s.controls.reserveSoc} y1={-2} y2={11} className="nw-reserve" />
        </g>
        <text x={BESS_X + 50} y={TILE_Y + 20} textAnchor="end" className="nw-tag strong">
          {(b.soc * 100).toFixed(0)} %
        </text>
        <Converter x={BESS_X} y={150} from="=" to="~" on={bessLive && b.mode !== 'idle'} fault={b.status === 'fault'} />
        <text x={BESS_X + 19} y={147} className="nw-tag strong">
          PCS
        </text>
        <text x={BESS_X + 19} y={160} className={`nw-tag ${b.gridForming ? 'forming' : ''}`}>
          {b.gridForming ? 'forms grid' : 'follows grid'}
        </text>
      </Part>
      <Part id="tx-4" x={BESS_X - 20} y={238} w={134} h={52} label="Transformer TX-04, battery" ctx={ctx}>
        <Xfmr x={BESS_X} y={264} top={byV ? V.v04 : 'var(--text-secondary)'} bottom={byV ? V.v11 : 'var(--text-secondary)'} tag="TX-04" detail={txDetail('tx-4')} />
      </Part>
      <Breaker x={BESS_X} y={316} closed={bessLive} tag="CB-04" />

      {/* ── diesel ── */}
      {s.diesels.map((d, i) => (
        <Part key={d.id} id={d.id} x={dgX[i] - dgW / 2 - 4} y={TILE_Y - 6} w={dgW + 8} h={156} label={d.name} ctx={ctx}>
          <Tile
            x={dgX[i]}
            y={TILE_Y}
            w={dgW}
            color={SOURCE_COLORS.diesel}
            title={dgW > 80 ? `Diesel ${i + 1}` : `DG ${i + 1}`}
            value={d.state === 'running' ? reading(d.powerKW, 0, lvKV) : { off: 'Standby', starting: 'Starting', cooldown: 'Cooling', fault: 'FAULT', running: '' }[d.state]}
            sub={`fuel ${fmt((d.fuelL / d.tankL) * 100)} %`}
            state={d.state === 'fault' ? 'alert' : d.state === 'off' ? 'idle' : 'on'}
          />
          <g className={`nw-gen ${d.state}`} transform={`translate(${dgX[i]},126)`}>
            <circle r={13} />
            <text textAnchor="middle" y={4.5}>
              G
            </text>
          </g>
          <Breaker x={dgX[i]} y={168} closed={d.state === 'running'} tag={dgW > 80 ? `GCB-${i + 1}` : undefined} />
        </Part>
      ))}
      <Part id="tx-5" x={genX - 20} y={238} w={134} h={52} label="Transformer TX-05, diesel" ctx={ctx}>
        <Xfmr x={genX} y={264} top={byV ? V.v04 : 'var(--text-secondary)'} bottom={byV ? V.v11 : 'var(--text-secondary)'} tag="TX-05" detail={txDetail('tx-5')} />
      </Part>
      <Breaker x={genX} y={316} closed={genLive} tag="CB-05" />

      {/* ── distribution ── */}
      <Breaker x={LOAD_X} y={382} closed={live} tag="CB-03" />
      <Part id="tx-3" x={LOAD_X - 20} y={394} w={138} h={52} label="Transformer TX-03, 11 kV to 415 V" ctx={ctx}>
        <Xfmr x={LOAD_X} y={420} top={byV ? V.v11 : 'var(--text-secondary)'} bottom={byV ? V.v04 : 'var(--text-secondary)'} tag="TX-03" detail={txDetail('tx-3')} />
      </Part>
      <Part id="capbank" x={92} y={FEED_Y - 40} w={116} h={114} label="Capacitor bank" ctx={ctx}>
        <Breaker x={150} y={FEED_Y - 24} closed={live && s.reactive.capacitor > 0} />
        <Tile x={150} y={FEED_Y} w={104} color="var(--st-info)" title="Capacitors" value={`${fmt(live ? s.reactive.capacitor : 0)} kvar`} sub={`of ${fmt(live ? s.reactive.load : 0)} needed`} state={s.reactive.capacitor > 0 && live ? 'on' : 'idle'} />
      </Part>
      {s.feeders.map((x, i) => {
        const on = live && x.breaker === 'closed' && !x.shed;
        const tone = { critical: 'var(--st-crit)', essential: 'var(--st-info)', deferrable: 'var(--st-idle)' }[x.loadClass];
        return (
          <Part key={x.id} id={x.id} x={feederX(i) - 76} y={FEED_Y - 40} w={152} h={114} label={x.name} ctx={ctx}>
            <Breaker x={feederX(i)} y={FEED_Y - 24} closed={x.breaker === 'closed' && !x.shed && live} tripped={x.breaker === 'tripped'} tag={`F${i + 1}`} />
            <Tile
              x={feederX(i)}
              y={FEED_Y}
              w={144}
              color={tone}
              title={SHORT_NAME[x.id] ?? x.name}
              value={on ? reading(x.servedKW, x.kvar, lvKV) : x.breaker === 'tripped' ? 'TRIPPED' : x.breaker === 'open' ? 'OPEN' : x.shed && live ? 'SHED' : 'NO SUPPLY'}
              sub={x.loadClass}
              state={on ? 'on' : x.breaker === 'open' ? 'off' : 'alert'}
              icon={<circle cx={10} cy={8} r={5} className={`nw-lamp ${on ? 'on' : ''}`} />}
            />
          </Part>
        );
      })}

      <text x={46} y={NET_H - 14} className="nw-mode">
        {s.bus.mode === 'grid-connected'
          ? 'GRID-CONNECTED · the utility sets voltage and frequency'
          : s.bus.mode === 'islanded'
            ? `ISLAND · the ${s.bus.formingSource === 'battery' ? 'battery' : 'diesel genset'} sets voltage and frequency`
            : 'BLACKOUT · no source can form a voltage'}
      </text>
      {f.curtailed > 1 && (
        <text x={NET_W - 46} y={NET_H - 14} textAnchor="end" className="nw-mode warn">
          {fmt(f.curtailed)} kW of solar and wind held back
        </text>
      )}
    </svg>
  );
}

const SHORT_NAME: Record<string, string> = {
  'fd-1': 'District hospital',
  'fd-2': 'Water pumping',
  'fd-3': 'Homes north',
  'fd-4': 'Commercial centre',
  'fd-5': 'Agro-processing',
  'fd-6': 'Street lights & EV',
};
