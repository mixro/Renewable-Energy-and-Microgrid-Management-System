import type { DieselGenerator, SimState, WindTurbine } from '@/sim/types';
import { SOURCE_COLORS } from '@/utils/colors';
import { useRotor } from './useRotor';

/** Back edge of the site, where the ground meets the sky. */
export const HORIZON = 350;
/** Line on which every asset stands. */
export const BASE = 400;

/** Picks a colour between its daylight and its night version. */
export type Shade = (day: string, night: string) => string;

/** Concrete slab under an asset, drawn in the same perspective for all of them. */
export function Pad({ x, w, c }: { x: number; w: number; c: Shade }) {
  return (
    <>
      <path d={`M${x - w / 2 + 12},372 H${x + w / 2 - 12} L${x + w / 2},404 H${x - w / 2} Z`} fill={c('#a9b1ac', '#222b33')} />
      <rect x={x - w / 2} y={404} width={w} height={3} fill={c('#7f8883', '#161d24')} />
    </>
  );
}

export function Tree({ x, y = 372, k = 1, c }: { x: number; y?: number; k?: number; c: Shade }) {
  return (
    <g transform={`translate(${x},${y}) scale(${k})`} pointerEvents="none">
      <rect x={-1.5} y={-10} width={3} height={10} fill={c('#5d4a38', '#1c1a18')} />
      <ellipse cy={-19} rx={9} ry={12} fill={c('#3c7046', '#0f2219')} />
      <ellipse cx={-2.5} cy={-22} rx={5} ry={7} fill={c('#4f8757', '#142b1f')} />
    </g>
  );
}

/** Utility intake: tower line from the left, gantry, power transformer and switch house. */
export function Substation({ x, live, c }: { x: number; live: boolean; c: Shade }) {
  const steel = c('#5f6c7d', '#4a566b');
  const px = x - 60;
  const arms = [
    [250, 19],
    [274, 24],
    [298, 19],
  ];
  return (
    <g>
      <Pad x={x + 26} w={122} c={c} />
      {/* lattice tower */}
      <g stroke={steel} strokeWidth={1.6} fill="none" strokeLinejoin="round">
        <path d={`M${px - 15},${BASE} L${px - 5},300 L${px - 4},244 L${px},228 L${px + 4},244 L${px + 5},300 L${px + 15},${BASE}`} />
        <path d={`M${px - 15},${BASE} L${px + 11},362 L${px - 8},330 L${px + 5},300 M${px + 15},${BASE} L${px - 11},362 L${px + 8},330 L${px - 5},300`} strokeWidth={1} />
        <path d={`M${px - 5},300 L${px + 4},272 L${px - 4},246 M${px + 5},300 L${px - 4},272 L${px + 4},246`} strokeWidth={1} />
        {arms.map(([y, w]) => (
          <path key={y} d={`M${px - w},${y} H${px + w} L${px},${y - 7} Z`} />
        ))}
      </g>
      {/* three phase conductors, tower to gantry */}
      {arms.map(([y, w], i) => (
        <path key={y} d={`M0,${y - 8 + i} Q${(px - w) / 2},${y + 10} ${px - w},${y + 5} M${px + w},${y + 5} Q${x - 18},${y + 34} ${x + 2 + i * 18},322`} className={`st-line ${live ? '' : 'dead'}`} />
      ))}
      {/* gantry with insulators and droppers */}
      <path d={`M${x - 8},394 V318 M${x + 48},394 V318 M${x - 12},318 H${x + 52}`} stroke={steel} strokeWidth={3} fill="none" />
      {[0, 1, 2].map((i) => (
        <path key={i} d={`M${x + 2 + i * 18},320 V332`} stroke={c('#8a5a3c', '#5a4335')} strokeWidth={3.4} />
      ))}
      <path d={[0, 1, 2].map((i) => `M${x + 2 + i * 18},332 L${x + 11 + i * 9},352`).join(' ')} className={`st-line ${live ? '' : 'dead'}`} />
      {/* power transformer: bushings, conservator, tank and cooling fins */}
      {[0, 1, 2].map((i) => (
        <rect key={i} x={x + 9.5 + i * 9} y={350} width={3} height={13} fill={c('#8a5a3c', '#5a4335')} />
      ))}
      <rect x={x - 1} y={362} width={42} height={35} rx={2} fill={c('#7d8b9c', '#343f52')} stroke={c('#55616f', '#465369')} />
      {Array.from({ length: 7 }, (_, i) => (
        <line key={i} x1={x + 4 + i * 5.4} x2={x + 4 + i * 5.4} y1={369} y2={394} stroke={c('#5d6978', '#232c3b')} strokeWidth={2} />
      ))}
      {/* switch house */}
      <rect x={x + 56} y={362} width={28} height={36} fill={c('#d5d9da', '#39434f')} />
      <rect x={x + 53} y={357} width={34} height={6} rx={1} fill={c('#68747f', '#252d38')} />
      <rect x={x + 62} y={374} width={11} height={24} fill={c('#4c6f97', '#22314a')} />
      <circle cx={x + 79} cy={370} r={2.2} fill={live ? '#2fbf71' : '#f2545b'} />
    </g>
  );
}

/** Three straight rows of module tables with an inverter station at the end. */
export function SolarField({ x, c }: { x: number; c: Shade }) {
  const rows = [
    { y: 366, w: 132, h: 13 },
    { y: 384, w: 143, h: 15 },
    { y: 404, w: 154, h: 17 },
  ];
  const left = x - 90;
  return (
    <g>
      {rows.map(({ y, w, h }) => {
        const x0 = left + (154 - w) / 2;
        const slope = 5;
        const n = 12;
        return (
          <g key={y}>
            <path d={`M${x0 + 4},${y + 2} H${x0 + w} L${x0 + w - 5},${y + 5} H${x0 + 9} Z`} fill="#000" opacity={0.18} />
            {[0.12, 0.37, 0.63, 0.88].map((k) => (
              <line key={k} x1={x0 + w * k} x2={x0 + w * k} y1={y - 4} y2={y + 4} stroke={c('#66717d', '#3b4657')} strokeWidth={1.6} />
            ))}
            <path d={`M${x0},${y} L${x0 + slope},${y - h} H${x0 + w - slope} L${x0 + w},${y} Z`} fill="url(#panel)" stroke={c('#dfe7ef', '#51617e')} strokeWidth={1} />
            <path
              d={Array.from({ length: n - 1 }, (_, i) => {
                const k = (i + 1) / n;
                return `M${x0 + w * k},${y} L${x0 + slope + (w - 2 * slope) * k},${y - h}`;
              }).join(' ') + ` M${x0 + slope / 2},${y - h / 2} H${x0 + w - slope / 2}`}
              stroke={c('#9fb6d4', '#3c4d6d')}
              strokeWidth={0.7}
              fill="none"
            />
          </g>
        );
      })}
      <rect x={x + 71} y={374} width={20} height={28} rx={1.5} fill={c('#e3e7e8', '#3b4552')} />
      <rect x={x + 69} y={370} width={24} height={5} rx={1} fill={c('#68747f', '#252d38')} />
      <path d={`M${x + 75},382 h12 M${x + 75},386 h12 M${x + 75},390 h12`} stroke={c('#9aa4ab', '#26303c')} strokeWidth={1.4} />
    </g>
  );
}

function Turbine({ x, hub, r, t, c }: { x: number; hub: number; r: number; t: WindTurbine; c: Shade }) {
  // rotate in the hub's local frame: the pivot is exactly (0,0) = the hub
  const rotor = useRotor<SVGGElement>(t.status === 'stopped' ? 0 : t.rotorRpm);
  const blade = c('#ffffff', '#b9c4d6');
  return (
    <g>
      <ellipse cx={x} cy={398} rx={15} ry={4} fill={c('#a9b1ac', '#222b33')} />
      <path d={`M${x - 5.5},398 L${x - 2.4},${hub} H${x + 2.4} L${x + 5.5},398 Z`} fill="url(#tower)" />
      <rect x={x - 6} y={hub - 5} width={12} height={10} rx={3.5} fill={c('#d3dbe6', '#8e9bb0')} />
      <g transform={`translate(${x},${hub})`}>
        <g ref={rotor}>
          {[0, 120, 240].map((a) => (
            <path key={a} d={`M-1.8,0 C-4.6,${-r * 0.16} -3.4,${-r * 0.34} -0.6,${-r} L0.5,${-r} C1.8,${-r * 0.5} 2.2,${-r * 0.2} 1.8,0 Z`} fill={blade} transform={`rotate(${a})`} />
          ))}
          <circle r={4} fill={c('#aeb9c9', '#7a879d')} />
        </g>
      </g>
    </g>
  );
}

/** Turbines spaced so that the rotors never cross each other. */
export function WindFarm({ x, turbines, c }: { x: number; turbines: WindTurbine[]; c: Shade }) {
  const n = turbines.length;
  const gap = n > 2 ? 66 : 92;
  return (
    <g>
      {turbines.map((t, i) => (
        <Turbine key={t.id} t={t} x={x + (i - (n - 1) / 2) * gap} hub={n > 1 && i % 2 === 1 ? 152 : 226} r={n > 2 ? 48 : 57} c={c} />
      ))}
    </g>
  );
}

/** Battery container with a charge gauge on its side, and the two-way converter next to it. */
export function BatteryYard({ x, soc, low, c }: { x: number; soc: number; low: boolean; c: Shade }) {
  const cells = 10;
  const lit = Math.round(soc * cells);
  return (
    <g>
      <Pad x={x} w={168} c={c} />
      <rect x={x - 74} y={344} width={104} height={54} rx={2} fill={c('#eef1f3', '#3d4757')} stroke={c('#a4aeb8', '#566378')} />
      <rect x={x - 74} y={344} width={104} height={5} fill={SOURCE_COLORS.battery} opacity={0.85} />
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          <rect x={x - 70 + i * 24.6} y={375} width={22} height={20} fill="none" stroke={c('#b7c0c8', '#566378')} />
          <path d={`M${x - 66 + i * 24.6},380 h14 M${x - 66 + i * 24.6},384 h14 M${x - 66 + i * 24.6},388 h14`} stroke={c('#b7c0c8', '#566378')} strokeWidth={1.2} />
        </g>
      ))}
      <rect x={x - 69} y={354} width={94} height={15} rx={2.5} fill="#111a2c" />
      {Array.from({ length: cells }, (_, i) => (
        <rect key={i} x={x - 66 + i * 9} y={357} width={7} height={9} rx={1} fill={i < lit ? (low ? '#f0b429' : SOURCE_COLORS.battery) : '#2a3550'} />
      ))}
      {/* converter */}
      <rect x={x + 41} y={358} width={32} height={40} rx={2} fill={c('#dfe4e8', '#39434f')} stroke={c('#a4aeb8', '#566378')} />
      <path d={`M${x + 57},358 V398`} stroke={c('#a4aeb8', '#566378')} />
      <path d={`M${x + 45},388 h8 M${x + 45},392 h8 M${x + 61},388 h8 M${x + 61},392 h8`} stroke={c('#a4aeb8', '#566378')} strokeWidth={1.3} />
      <circle cx={x + 49} cy={365} r={2} fill="#2fbf71" />
      <path d={`M${x + 30},394 H${x + 41}`} stroke={c('#6d7884', '#566378')} strokeWidth={4} />
    </g>
  );
}

/** Closed generator sets with exhaust, and the day tank. */
export function DieselYard({ x, diesels, c }: { x: number; diesels: DieselGenerator[]; c: Shade }) {
  const n = diesels.length;
  const w = n > 2 ? 38 : 54;
  const x0 = x - 76;
  return (
    <g>
      <Pad x={x} w={168} c={c} />
      {diesels.map((d, i) => {
        const gx = x0 + i * (w + 5);
        const on = d.state === 'running' || d.state === 'starting' || d.state === 'cooldown';
        const fault = d.state === 'fault';
        return (
          <g key={d.id}>
            <rect x={gx + w - 13} y={338} width={5} height={24} fill={c('#5b646d', '#39424d')} />
            {on && [0, 1, 2].map((k) => <circle key={k} cx={gx + w - 10} cy={334} r={5} className="st-smoke" style={{ animationDelay: `${k * 0.6}s` }} />)}
            <rect x={gx} y={360} width={w} height={36} rx={2} fill={c('#d9803f', '#4b3426')} stroke={on ? SOURCE_COLORS.diesel : c('#a75f2c', '#6a4a35')} strokeWidth={on ? 2 : 1} />
            <rect x={gx} y={394} width={w} height={4} fill={c('#3f464d', '#1a2027')} />
            <path d={Array.from({ length: 5 }, (_, k) => `M${gx + 5},${369 + k * 5} h${w * 0.42}`).join(' ')} stroke={c('#8f4e22', '#2c1f17')} strokeWidth={2} />
            <rect x={gx + w * 0.62} y={367} width={w * 0.26} height={23} fill="none" stroke={c('#a75f2c', '#6a4a35')} />
            <circle cx={gx + w - 6} cy={364.5} r={2} fill={fault ? '#f2545b' : on ? '#2fbf71' : '#7d8aa6'} />
          </g>
        );
      })}
      {n < 4 && (
        <g>
          <rect x={x + 53} y={364} width={24} height={30} rx={6} fill={c('#e6eaec', '#46505e')} stroke={c('#a4aeb8', '#566378')} />
          <rect x={x + 53} y={376} width={24} height={4} fill={SOURCE_COLORS.diesel} />
          <path d={`M${x + 57},394 v4 M${x + 73},394 v4`} stroke={c('#5b646d', '#39424d')} strokeWidth={2.5} />
        </g>
      )}
    </g>
  );
}

/** Town with one building group for each feeder; a group without supply goes dark. */
export function Town({ x, s, night, c }: { x: number; s: SimState; night: boolean; c: Shade }) {
  const energised = s.bus.mode !== 'blackout';
  const feeder = (id: string) => s.feeders.find((f) => f.id === id);
  const on = (id: string) => {
    const f = feeder(id);
    return energised && !!f && !f.shed && f.breaker === 'closed';
  };
  const pane = (id: string) => (on(id) ? (night ? '#ffdf94' : '#8fb8dd') : '#151c29');
  const tip = (id: string) => <title>{`${feeder(id)?.name}: ${on(id) ? `${Math.round(feeder(id)?.servedKW ?? 0)} kW` : 'no supply'}`}</title>;
  const off = (id: string, dx: number, y: number) =>
    !on(id) && (
      <g transform={`translate(${x + dx},${y})`}>
        <circle r={7} fill="#111a2c" stroke="#f2545b" strokeWidth={1.6} />
        <path d="M-2.6,-2.6 L2.6,2.6 M2.6,-2.6 L-2.6,2.6" stroke="#f2545b" strokeWidth={1.8} />
      </g>
    );
  const windows = (id: string, dx: number, y: number, cols: number, rows: number, gx: number, gy: number, w: number, h: number) =>
    Array.from({ length: cols * rows }, (_, i) => <rect key={i} x={x + dx + (i % cols) * gx} y={y + Math.floor(i / cols) * gy} width={w} height={h} fill={pane(id)} />);

  return (
    <g>
      {/* water pumping station */}
      <g>
        {tip('fd-2')}
        <path d={`M${x - 103},318 L${x - 107},380 M${x - 85},318 L${x - 81},380 M${x - 105},350 H${x - 83} M${x - 94},318 V380`} stroke={c('#76828f', '#465369')} strokeWidth={2.4} fill="none" />
        <path d={`M${x - 112},294 H${x - 76} V312 Q${x - 94},326 ${x - 112},312 Z`} fill={c('#c4d3df', '#3b495e')} />
        <path d={`M${x - 114},294 L${x - 94},284 L${x - 74},294 Z`} fill={c('#5b88ad', '#283a52')} />
        <rect x={x - 108} y={380} width={30} height={20} fill={c('#d8d3c8', '#39404b')} />
        <rect x={x - 110} y={376} width={34} height={5} fill={c('#5b88ad', '#283a52')} />
        <rect x={x - 103} y={386} width={8} height={6} fill={pane('fd-2')} />
        {off('fd-2', -94, 303)}
      </g>
      {/* agro-processing plant */}
      <g>
        {tip('fd-5')}
        <rect x={x + 88} y={296} width={8} height={60} fill={c('#b78d74', '#43382f')} />
        <rect x={x + 88} y={302} width={8} height={5} fill={c('#f3efe9', '#5d5149')} />
        <path d={`M${x + 48},384 V340 L${x + 64},328 V340 L${x + 80},328 V340 L${x + 96},328 V340 L${x + 112},328 V384 Z`} fill={c('#b9c1c6', '#333d49')} />
        {windows('fd-5', 53, 347, 4, 1, 15, 0, 9, 8)}
        {off('fd-5', 80, 316)}
      </g>
      {/* commercial centre */}
      <g>
        {tip('fd-4')}
        <rect x={x + 4} y={296} width={38} height={92} fill={c('#8fa3b8', '#2c384c')} />
        <rect x={x + 2} y={293} width={42} height={4} fill={c('#66788b', '#222c3c')} />
        {windows('fd-4', 9, 303, 3, 6, 10.5, 11, 7, 7)}
        {off('fd-4', 23, 282)}
      </g>
      {/* hospital */}
      <g>
        {tip('fd-1')}
        <rect x={x - 66} y={340} width={62} height={60} fill={c('#f4f5f3', '#434d5c')} />
        <rect x={x - 68} y={337} width={66} height={4} fill={c('#9aa6ae', '#2b3441')} />
        <rect x={x - 43} y={318} width={16} height={19} rx={2} fill={on('fd-1') ? '#d9363e' : '#4a4f5c'} />
        <path d={`M${x - 35},322 v11 M${x - 40.5},327.5 h11`} stroke="#fff" strokeWidth={3} />
        {windows('fd-1', -60, 347, 4, 3, 14, 13, 8, 7)}
        <rect x={x - 41} y={386} width={12} height={14} fill={c('#5c7f9f', '#1d2a3d')} />
        {off('fd-1', -56, 326)}
      </g>
      {/* homes */}
      <g>
        {tip('fd-3')}
        {[12, 46, 80].map((dx, i) => (
          <g key={dx}>
            <rect x={x + dx} y={380} width={24} height={20} fill={c(['#efe3cc', '#e2d5c4', '#ecdcd0'][i], '#3a3d45')} />
            <path d={`M${x + dx - 3},381 L${x + dx + 12},367 L${x + dx + 27},381 Z`} fill={c('#a4523d', '#3d2925')} />
            <rect x={x + dx + 4} y={385} width={6} height={6} fill={pane('fd-3')} />
            <rect x={x + dx + 14} y={387} width={6} height={13} fill={c('#6d5140', '#22201f')} />
          </g>
        ))}
        {off('fd-3', 58, 361)}
      </g>
      {/* street lighting */}
      <g>
        {tip('fd-6')}
        {[-72, 2, 76, 112].map((dx) => (
          <g key={dx}>
            {on('fd-6') && night && <circle cx={x + dx + 5} cy={375} r={18} fill="url(#lampglow)" />}
            <path d={`M${x + dx},404 V373 H${x + dx + 6}`} stroke={c('#525d69', '#4d596b')} strokeWidth={1.7} fill="none" />
            <rect x={x + dx + 3} y={372} width={6} height={2.6} rx={1} fill={on('fd-6') && night ? '#ffe29a' : c('#7f8a96', '#39424f')} />
          </g>
        ))}
        {off('fd-6', 112, 361)}
      </g>
    </g>
  );
}
