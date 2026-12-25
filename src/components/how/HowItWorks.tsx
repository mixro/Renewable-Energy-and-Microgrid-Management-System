import { useRef, useState } from 'react';
import { useTicker } from '@/components/flow/ticker';
import { useRotor } from '@/components/site/useRotor';
import { Slider, ToggleRow } from '@/components/ui/Controls';
import type { SimState } from '@/sim/types';
import { formatDuration } from '@/sim/time';
import { SOURCE_COLORS } from '@/utils/colors';
import { fmt } from '@/utils/format';
import { Fold, HowCard, HowPicture, Stream, Wave } from './shared';

const Arrow = ({ x, y }: { x: number; y: number }) => <path d={`M${x},${y} h18 m-6,-5 l6,5 l-6,5`} className="how-arrow" />;

/* ── solar ────────────────────────────────────────────────────────────── */
export function SolarHow({ s }: { s: SimState }) {
  const poa = s.pvArrays[0].poaIrradiance;
  const light = Math.min(1, poa / 1000);
  const dc = s.pvArrays.reduce((a, p) => a + p.dcPowerKW, 0);
  const ac = s.flows.pv;
  const cap = s.inverters.reduce((a, i) => a + i.ratedKW, 0);
  const C = SOURCE_COLORS.pv;
  return (
    <HowCard
      title="How sunlight becomes grid power"
      steps={[
        { h: 'Light hits the cell', t: `${fmt(poa)} W/m² reaches the panels now.` },
        { h: 'The cell gives direct current', t: `${fmt(dc)} kW of DC. More light means more current.` },
        { h: 'The inverter shapes it', t: 'Fast switches cut the DC into pulses that follow a sine wave.' },
        { h: 'Alternating current leaves', t: `${fmt(ac)} kW at 50 Hz, in step with the network.` },
      ]}
    >
      <HowPicture label="Animation: light on a solar cell, direct current, inverter and alternating current" left={[4, 476]} right={[488, 360]}>
        <circle cx={48} cy={34} r={20} fill="#ffd257" opacity={0.25 + 0.75 * light} />
        <Stream from={[64, 48]} to={[150, 128]} count={5} rate={light > 0.01 ? 90 : 0} color="#ffd257" r={1.4 + 2 * light} lanes={[-34, -12, 10, 32]} />
        <g transform="translate(70,120)">
          <path d="M20,64 L52,14 H190 L160,64 Z" className="how-panel" />
          <path d="M42,30 H180 M31,47 H170 M98,14 L68,64 M144,14 L114,64" className="how-panel-grid" />
          <text x={104} y={90} textAnchor="middle" className="how-label">
            Solar panels
          </text>
        </g>
        <Arrow x={266} y={150} />
        <g transform="translate(300,0)">
          <rect y={88} width={150} height={112} rx={8} className="how-scope" />
          <line x1={10} x2={140} y1={176} y2={176} className="how-axis" />
          <path d={`M10,${176 - 70 * light} H140`} stroke={C} strokeWidth={3} style={{ transition: 'd 0.4s' }} />
          <Stream from={[10, 176 - 70 * light]} to={[140, 176 - 70 * light]} count={6} rate={light > 0.01 ? 60 : 0} color={C} r={3.4} />
          <text x={75} y={222} textAnchor="middle" className="how-label">
            Direct current (DC)
          </text>
        </g>
        <Arrow x={458} y={150} />
        <Fold />
        <g transform="translate(492,0)">
          <rect y={98} width={96} height={96} rx={12} className="how-box" />
          <Pulses x={12} y={146} w={72} on={ac > 0.5} />
          <text x={48} y={222} textAnchor="middle" className="how-label">
            Inverter
          </text>
        </g>
        <Arrow x={596} y={150} />
        <g transform="translate(630,0)">
          <rect y={88} width={210} height={112} rx={8} className="how-scope" />
          <line x1={10} x2={200} y1={144} y2={144} className="how-axis" />
          <Wave x={10} y={144} w={190} amp={cap > 0 ? 44 * Math.min(1, ac / cap) : 0} cycles={2.5} speed={0.7} color={C} />
          <text x={105} y={222} textAnchor="middle" className="how-label">
            Alternating current (AC)
          </text>
        </g>
      </HowPicture>
    </HowCard>
  );
}

/** Pulse-width modulation: pulses are wide where the sine is high. */
function Pulses({ x, y, w, on }: { x: number; y: number; w: number; on: boolean }) {
  const ref = useRef<SVGPathElement>(null);
  const ph = useRef(0);
  const draw = (phase: number) => {
    const n = 11;
    const cw = w / n;
    let d = `M${x},${y}`;
    for (let i = 0; i < n; i++) {
      const v = Math.sin(((i + 0.5) / n) * 2 * Math.PI - phase);
      const pw = cw * 0.9 * Math.abs(v);
      const x0 = x + i * cw + (cw - pw) / 2;
      const h = v > 0 ? -30 : 30;
      d += `H${x0.toFixed(1)}v${h}h${pw.toFixed(1)}v${-h}`;
    }
    return d + `H${x + w}`;
  };
  useTicker((dt) => {
    if (!on) return;
    ph.current += dt * 0.7 * 2 * Math.PI;
    ref.current?.setAttribute('d', draw(ph.current));
  }, ref);
  return <path ref={ref} d={on ? draw(0) : `M${x},${y}H${x + w}`} fill="none" stroke="var(--text-secondary)" strokeWidth={1.6} />;
}

/* ── wind ─────────────────────────────────────────────────────────────── */
export function WindHow({ s }: { s: SimState }) {
  const t = s.turbines[0];
  const v = t.windSpeed;
  const spinning = t.status === 'online' || t.status === 'curtailed';
  const rotor = useRotor<SVGGElement>(spinning ? t.rotorRpm : 0);
  const C = SOURCE_COLORS.wind;
  const cube = (r: number) => Math.pow(r, 3);
  const top = 130;
  const ratio = Math.min(1, cube(v / t.ratedSpeed));
  return (
    <HowCard
      title="How wind becomes grid power"
      steps={[
        { h: 'Wind pushes the blades', t: `${v.toFixed(1)} m/s at the hub, so the rotor turns at ${fmt(spinning ? t.rotorRpm : 0)} rpm.` },
        { h: 'Power grows with the cube', t: `Half the wind gives only one eighth of the power. ${v >= t.ratedSpeed && v < t.cutOut ? 'Above rated speed the blades pitch to hold the limit.' : ''}` },
        { h: 'The generator follows the rotor', t: 'Its frequency changes with every gust, so it cannot feed the network directly.' },
        { h: 'The converter cleans it up', t: `${fmt(t.powerKW)} kW leaves at a steady 50 Hz.` },
      ]}
    >
      <HowPicture label="Animation: wind turns a rotor, a generator and a converter feed the network" left={[0, 464]} right={[466, 386]}>
        <Stream from={[4, 74]} to={[210, 74]} count={5} rate={v * 13} color="var(--text-muted)" r={2} lanes={[-52, -34, -14, 8, 28, 48]} />
        <path d="M118,208 L122.5,84 h5 L132,208 Z" fill="var(--text-secondary)" />
        <g transform="translate(125,80)">
          <circle r={62} className="how-swept" />
          <g ref={rotor}>
            {[0, 120, 240].map((a) => (
              <path key={a} d="M0,0 C5,-12 5,-44 0,-62 C-4,-44 -4,-12 0,0Z" fill="var(--text-primary)" transform={`rotate(${a})`} />
            ))}
          </g>
          <circle r={5} fill={C} />
        </g>
        <text x={125} y={224} textAnchor="middle" className="how-label">
          Rotor
        </text>
        <g transform="translate(262,0)">
          <rect y={50} width={170} height={150} rx={8} className="how-scope" />
          <line x1={16} x2={156} y1={184} y2={184} className="how-axis" />
          {[0.25, 0.5, 0.75, 1].map((r, i) => (
            <g key={r} transform={`translate(${22 + i * 34},0)`}>
              <rect width={24} y={184 - Math.max(2, top * 0.86 * cube(r))} height={Math.max(2, top * 0.86 * cube(r))} rx={3} fill={C} opacity={0.35} />
              <text x={12} y={196} textAnchor="middle" className="how-tiny">
                {fmt(r * t.ratedSpeed)}
              </text>
            </g>
          ))}
          <line x1={16} x2={156} y1={184 - top * 0.86 * ratio} y2={184 - top * 0.86 * ratio} stroke={C} strokeWidth={2} strokeDasharray="4 4" />
          <text x={20} y={66} className="how-tiny">
            power at m/s
          </text>
          <text x={85} y={224} textAnchor="middle" className="how-label">
            Cube law
          </text>
        </g>
        <Arrow x={440} y={126} />
        <Fold />
        <g transform="translate(472,0)">
          <rect y={70} width={146} height={112} rx={8} className="how-scope" />
          <Wave x={10} y={126} w={126} amp={spinning ? 14 + 26 * Math.sqrt(ratio) : 0} cycles={1 + 2.6 * Math.min(1, v / t.ratedSpeed)} speed={0.15 + v * 0.05} color="var(--text-secondary)" />
          <text x={73} y={224} textAnchor="middle" className="how-label">
            Generator output
          </text>
        </g>
        <Arrow x={626} y={126} />
        <g transform="translate(660,0)">
          <rect y={70} width={186} height={112} rx={8} className="how-scope" />
          <Wave x={10} y={126} w={166} amp={spinning ? 42 * (t.powerKW / t.ratedKW) : 0} cycles={2.5} speed={0.7} color={C} />
          <text x={93} y={224} textAnchor="middle" className="how-label">
            50 Hz to the network
          </text>
        </g>
      </HowPicture>
    </HowCard>
  );
}

/* ── battery ──────────────────────────────────────────────────────────── */
export function BatteryHow({ s }: { s: SimState }) {
  const b = s.batteries[0];
  const k = Math.min(1, Math.abs(b.powerKW) / b.maxDischargeKW);
  // charging moves lithium ions from the cathode (right) to the anode (left)
  const dir = b.mode === 'charging' ? -1 : b.mode === 'discharging' ? 1 : 0;
  const rate = dir * (26 + 70 * k);
  const C = SOURCE_COLORS.battery;
  const cells = 24;
  const inAnode = Math.round(cells * b.soc);
  const grid = (n: number, x0: number, label: string) =>
    Array.from({ length: cells }, (_, i) => (
      <circle key={`${label}${i}`} cx={x0 + (i % 4) * 24} cy={74 + Math.floor(i / 4) * 21} r={6.5} fill={i < n ? C : 'transparent'} stroke={C} strokeOpacity={0.35} style={{ transition: 'fill 0.6s' }} />
    ));
  return (
    <HowCard
      title="What happens inside the battery"
      steps={[
        {
          h: b.mode === 'charging' ? 'Charging now' : b.mode === 'discharging' ? 'Discharging now' : 'Resting now',
          t: b.mode === 'idle' ? 'No current, so the ions stay where they are.' : `${fmt(Math.abs(b.powerKW))} kW ${b.mode === 'charging' ? 'pushes lithium ions into the graphite.' : 'is released as ions travel back to the cathode.'}`,
        },
        { h: 'Ions inside, electrons outside', t: 'Ions cross the separator. Electrons cannot, so they take the outer circuit, and that is the current we use.' },
        { h: 'State of charge', t: `${(b.soc * 100).toFixed(0)} % of the usable ions sit in the graphite. The controller keeps ${b.socMin * 100} to ${b.socMax * 100} % to protect the cells.` },
        {
          h: b.gridForming ? 'The converter forms the grid' : 'The converter follows the grid',
          t: b.gridForming ? 'It makes its own 50 Hz wave and everyone else follows it.' : 'It measures the network wave and pushes current in step with it.',
        },
      ]}
    >
      <HowPicture label="Animation: lithium ions moving between the electrodes of a battery cell" left={[108, 464]} right={[576, 262]}>
        <rect x={120} y={50} width={124} height={150} rx={8} className="how-box" />
        <rect x={400} y={50} width={124} height={150} rx={8} className="how-box" />
        <rect x={244} y={50} width={156} height={150} className="how-electrolyte" />
        <line x1={322} x2={322} y1={50} y2={200} className="how-separator" />
        {grid(inAnode, 146, 'a')}
        {grid(cells - inAnode, 426, 'c')}
        <Stream from={[252, 125]} to={[392, 125]} count={4} rate={rate} color={C} r={8} lanes={[-48, -16, 16, 48]} label="Li⁺" />
        <path d="M182,50 V22 H462 V50" className="how-wire" />
        <Stream from={[182, 22]} to={[462, 22]} count={7} rate={rate * 1.6} color="var(--c-grid)" r={5} label="e⁻" />
        <text x={182} y={220} textAnchor="middle" className="how-label">
          Graphite anode (−)
        </text>
        <text x={322} y={220} textAnchor="middle" className="how-label">
          Electrolyte
        </text>
        <text x={462} y={220} textAnchor="middle" className="how-label">
          LFP cathode (+)
        </text>
        <Arrow x={546} y={125} />
        <Fold />
        <g transform="translate(582,0)">
          <rect y={50} width={250} height={150} rx={8} className="how-scope" />
          <line x1={10} x2={240} y1={125} y2={125} className="how-axis" />
          <Wave x={10} y={125} w={230} amp={s.bus.mode === 'blackout' ? 0 : 48} cycles={2.5} speed={0.7} color="var(--text-muted)" width={5} />
          <Wave x={10} y={125} w={230} amp={dir === 0 && !b.gridForming ? 0 : 14 + 34 * k} cycles={2.5} speed={0.7} color={C} offset={dir < 0 ? Math.PI : 0} />
          <text x={125} y={220} textAnchor="middle" className="how-label">
            Network voltage (grey) and battery current
          </text>
        </g>
      </HowPicture>
    </HowCard>
  );
}

/* ── diesel ───────────────────────────────────────────────────────────── */
const DG_STAGES = ['Standby', 'Crank and warm up', 'On load', 'Cool down'];
export function DieselHow({ s }: { s: SimState }) {
  const d = s.diesels.find((x) => x.state !== 'off') ?? s.diesels[0];
  const stage = d ? { off: 0, starting: 1, running: 2, cooldown: 3, fault: 1 }[d.state] : 0;
  const rpm = !d || d.state === 'off' || d.state === 'fault' ? 0 : d.state === 'starting' ? Math.min(1500, 180 + (d.stateTimerS / d.startupDelayS) * 1320) : 1500;
  const crank = useRef<SVGGElement>(null);
  const ang = useRef(0);
  const rpmRef = useRef(rpm);
  rpmRef.current = rpm;
  useTicker((dt) => {
    ang.current += dt * (rpmRef.current / 1500) * 2 * Math.PI * 1.6;
    const kids = crank.current?.children;
    if (kids) for (let i = 0; i < kids.length; i++) kids[i].setAttribute('transform', `translate(${i * 34},${(Math.sin(ang.current + (i * Math.PI) / 2) * 17).toFixed(2)})`);
  }, crank);
  if (!d) return null;
  const needle = -120 + (rpm / 1800) * 240;
  const C = SOURCE_COLORS.diesel;
  return (
    <HowCard
      title={`How a genset takes over · ${d.name.split(' ·')[0]}`}
      steps={[
        { h: 'Standby', t: 'Heaters keep the engine warm so it can start at any time.' },
        { h: 'Crank and warm up', t: `About ${d.startupDelayS} seconds. The battery must hold the network during this time.` },
        { h: 'On load', t: 'The engine turns at 1,500 rpm. With four poles that makes exactly 50 Hz.' },
        { h: 'Cool down', t: 'Two minutes without load let the turbocharger cool before the stop.' },
      ]}
    >
      <HowPicture label="Animation: engine, speed gauge and start sequence of a diesel genset" left={[32, 472]} right={[536, 210]}>
        <g transform="translate(40,34)">
          <rect y={28} width={170} height={94} rx={8} className="how-box" />
          <g ref={crank} transform="translate(18,70)">
            {[0, 1, 2, 3].map((i) => (
              <g key={i} transform={`translate(${i * 34},${Math.sin((i * Math.PI) / 2) * 17})`}>
                <rect width={26} height={18} rx={3} fill={d.state === 'running' ? C : 'var(--st-idle)'} />
                <line x1={13} x2={13} y1={18} y2={32} stroke="var(--text-muted)" strokeWidth={3} />
              </g>
            ))}
          </g>
          <line x1={170} x2={206} y1={75} y2={75} stroke="var(--text-secondary)" strokeWidth={6} />
          <circle cx={244} cy={75} r={38} className="how-box" />
          <text x={244} y={84} textAnchor="middle" fontSize={26} fontWeight={700} fill="var(--text-primary)">
            G
          </text>
          <text x={85} y={146} textAnchor="middle" className="how-label">
            Engine
          </text>
          <text x={244} y={146} textAnchor="middle" className="how-label">
            Generator
          </text>
        </g>
        <g transform="translate(430,110)">
          <circle r={66} className="how-scope" />
          {Array.from({ length: 7 }, (_, i) => {
            const a = ((-210 + i * 40) * Math.PI) / 180;
            return (
              <g key={i}>
                <line x1={Math.cos(a) * 56} y1={Math.sin(a) * 56} x2={Math.cos(a) * 64} y2={Math.sin(a) * 64} stroke={i === 5 ? 'var(--st-good)' : 'var(--text-muted)'} strokeWidth={i === 5 ? 4 : 2} />
                <text x={Math.cos(a) * 45} y={Math.sin(a) * 45 + 3} textAnchor="middle" className="how-tiny">
                  {i * 3}
                </text>
              </g>
            );
          })}
          <line y2={-48} stroke={C} strokeWidth={3.5} strokeLinecap="round" transform={`rotate(${needle})`} className="how-needle" />
          <circle r={5} fill={C} />
          <text y={34} textAnchor="middle" className="how-value">
            {fmt(rpm)}
          </text>
          <text y={86} textAnchor="middle" className="how-label">
            Speed, rpm × 100
          </text>
        </g>
        <Fold />
        <g transform="translate(540,60)">
          {DG_STAGES.map((l, i) => (
            <g key={l} transform={`translate(0,${i * 34})`} className={`how-stage ${i === stage ? (d.state === 'fault' ? 'fault' : 'on') : ''}`}>
              <circle cx={10} cy={8} r={8} />
              {i < 3 && <line x1={10} x2={10} y1={18} y2={32} />}
              <text x={30} y={13}>
                {i === 1 && d.state === 'fault' ? 'Failed to start' : l}
                {i === stage && d.state !== 'off' && d.state !== 'fault' ? ` · ${formatDuration(d.stateTimerS)}` : ''}
              </text>
            </g>
          ))}
        </g>
      </HowPicture>
    </HowCard>
  );
}

/* ── synchronising: a trainer ─────────────────────────────────────────── */
export function SyncHow({ s }: { s: SimState }) {
  const [slip, setSlip] = useState(0.25); // Hz, microgrid minus utility
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [held, setHeld] = useState<number | null>(null);
  const angle = useRef(120);
  const needle = useRef<SVGGElement>(null);
  const slipRef = useRef(slip);
  slipRef.current = slip;
  const wave = useRef<SVGPathElement>(null);
  const lamp = useRef<SVGCircleElement>(null);
  const phase = useRef(0);
  const heldRef = useRef(held);
  heldRef.current = held;
  const sine = (off: number) => {
    let d = '';
    for (let i = 0; i <= 70; i++) d += `${i ? 'L' : 'M'}${(470 + i * 5).toFixed(0)},${(112 - 46 * Math.sin((i / 70) * 2.5 * 2 * Math.PI + off)).toFixed(1)}`;
    return d;
  };
  const util = useRef<SVGPathElement>(null);
  useTicker((dt) => {
    if (heldRef.current === null) angle.current = ((angle.current + slipRef.current * 360 * dt + 540) % 360) - 180;
    phase.current -= dt * 0.6 * 2 * Math.PI;
    needle.current?.setAttribute('transform', `rotate(${angle.current.toFixed(1)})`);
    util.current?.setAttribute('d', sine(phase.current));
    wave.current?.setAttribute('d', sine(phase.current + (angle.current * Math.PI) / 180));
    // the lamp shows the voltage across the open breaker: dark means in step
    lamp.current?.setAttribute('opacity', Math.abs(Math.sin((angle.current * Math.PI) / 360)).toFixed(2));
  }, needle);
  const close = () => {
    const a = Math.abs(angle.current);
    const okA = a <= 10;
    const okF = Math.abs(slip) <= 0.1;
    setHeld(angle.current);
    setResult({
      ok: okA && okF,
      text:
        okA && okF
          ? `Smooth. Angle ${a.toFixed(0)}°, difference ${Math.abs(slip).toFixed(2)} Hz. This is what the relay waits for.`
          : !okF
            ? `Refused: the difference of ${Math.abs(slip).toFixed(2)} Hz is above 0.10 Hz. Bring the speeds closer first.`
            : `Refused: the angle was ${a.toFixed(0)}°. Closing now would send a heavy current surge through the breaker. Wait until the pointer is within 10° of the top.`,
    });
  };
  const g = s.grid;
  return (
    <HowCard
      title="Try it: synchronise with the utility"
      steps={[
        { h: 'Two waves, one breaker', t: 'Grey is the utility and blue is the microgrid. Before CB-01 may close, both must rise and fall together.' },
        { h: 'Match the speed', t: 'Move the slider until the pointer turns very slowly. The allowed difference is 0.10 Hz.' },
        { h: 'Match the moment', t: 'Close when the pointer is at the top. The lamp is dark when both sides are equal.' },
        {
          h: 'In the plant now',
          t: g.breakerClosed ? 'CB-01 is closed and both sides are in step.' : g.available && !s.controls.islandCommand ? `The relay is watching the utility: ${fmt(g.resyncTimerS)} of 300 seconds.` : 'CB-01 is open and the site runs alone.',
        },
      ]}
    >
      <HowPicture label="Synchroscope with two voltage waves" left={[56, 306]} right={[452, 386]}>
        <g transform="translate(150,112)">
          <circle r={88} className="how-scope" />
          <path d="M0,0 L-15.3,-86.7 A88,88 0 0 1 15.3,-86.7 Z" fill="var(--st-good)" opacity={0.3} />
          <text y={-96} textAnchor="middle" className="how-tiny">
            in step
          </text>
          <text x={-46} y={50} textAnchor="middle" className="how-tiny">
            slow
          </text>
          <text x={46} y={50} textAnchor="middle" className="how-tiny">
            fast
          </text>
          <g ref={needle} transform={`rotate(${angle.current})`}>
            <path d="M-4,12 L0,-76 L4,12 Z" fill="var(--c-grid)" />
          </g>
          <circle r={6} fill="var(--text-primary)" />
        </g>
        <g transform="translate(330,112)">
          <circle r={26} className="how-scope" />
          <circle ref={lamp} r={20} fill="#ffd257" opacity={0.5} />
          <text y={52} textAnchor="middle" className="how-label">
            Sync lamp
          </text>
        </g>
        <Fold />
        <rect x={460} y={40} width={370} height={144} rx={8} className="how-scope" />
        <path ref={util} d={sine(0)} fill="none" stroke="var(--text-muted)" strokeWidth={5} />
        <path ref={wave} d={sine(1)} fill="none" stroke="var(--c-grid)" strokeWidth={2.4} />
      </HowPicture>
      <div className="how-try">
        <Slider label="Microgrid speed against the utility" min={-0.5} max={0.5} step={0.01} value={slip} display={`${slip > 0 ? '+' : ''}${slip.toFixed(2)} Hz`} onChange={setSlip} />
        {held === null ? (
          <button className="btn primary" onClick={close}>
            Close breaker
          </button>
        ) : (
          <button
            className="btn"
            onClick={() => {
              setHeld(null);
              setResult(null);
              angle.current = 140;
            }}
          >
            Try again
          </button>
        )}
        {result && (
          <p className={`how-result ${result.ok ? 'good' : 'crit'}`} role="status">
            {result.text}
          </p>
        )}
      </div>
    </HowCard>
  );
}

/* ── frequency and load shedding: a trainer ───────────────────────────── */
const STAGES = [
  { hz: 49.2, name: 'Deferrable', kw: 180 },
  { hz: 48.8, name: 'Essential', kw: 250 },
];
export function BalanceHow() {
  const [load, setLoad] = useState(500);
  const [auto, setAuto] = useState(true);
  const [view, setView] = useState({ f: 50, shed: 0, dead: false });
  const sim = useRef({ f: 50, shed: 0, dead: false, acc: 0 });
  const p = useRef({ load, auto });
  p.current = { load, auto };
  const beam = useRef<SVGGElement>(null);
  const GEN = 550;
  useTicker((dt) => {
    const m = sim.current;
    if (!m.dead) {
      const cut = STAGES.slice(0, m.shed).reduce((a, x) => a + x.kw, 0);
      const l = Math.max(0, p.current.load - cut) * (1 + 0.02 * (m.f - 50));
      // sources raise their output as the frequency falls (droop), up to their limit
      const gen = Math.max(0, Math.min(GEN, 500 - (m.f - 50) * 900));
      m.f = Math.min(51.5, m.f + (dt * (gen - l) * 50) / (2 * 5 * 700));
      if (p.current.auto && m.shed < STAGES.length && m.f < STAGES[m.shed].hz) m.shed++;
      if (m.f < 47.5) {
        m.dead = true;
        m.f = 0;
      }
    }
    m.acc += dt;
    const net = m.dead ? 0 : m.f - 50;
    beam.current?.setAttribute('transform', `rotate(${Math.max(-14, Math.min(14, -net * 7)).toFixed(2)})`);
    if (m.acc > 0.12) {
      m.acc = 0;
      setView({ f: m.f, shed: m.shed, dead: m.dead });
    }
  }, beam);
  const reset = () => {
    sim.current = { f: 50, shed: 0, dead: false, acc: 0 };
    setLoad(500);
    setView({ f: 50, shed: 0, dead: false });
  };
  const y = (hz: number) => 30 + ((51 - hz) / 3.5) * 150;
  const cut = STAGES.slice(0, view.shed).reduce((a, x) => a + x.kw, 0);
  const tone = view.dead || view.f < 49 ? 'var(--st-crit)' : view.f < 49.5 ? 'var(--st-warn)' : 'var(--st-good)';
  return (
    <HowCard
      title="Try it: keep the balance"
      steps={[
        { h: 'Frequency is the balance', t: 'Too much demand slows the network down. Too much generation speeds it up.' },
        { h: 'Sources react first', t: `They give more power as the frequency falls, but this small island can give ${GEN} kW at most.` },
        { h: 'Then the controller sheds load', t: 'Deferrable feeders go at 49.2 Hz and essential ones at 48.8 Hz. Hospital and water stay on.' },
        { h: 'Without shedding', t: 'Below 47.5 Hz every source disconnects to protect itself, and that is a blackout.' },
      ]}
    >
      <HowPicture label="Balance between generation and demand with a frequency scale" left={[36, 428]} right={[444, 408]}>
        <path d="M250,196 L230,212 H270 Z" fill="var(--text-muted)" />
        <line x1={250} x2={250} y1={100} y2={198} stroke="var(--text-muted)" strokeWidth={5} />
        <g transform="translate(250,100)">
          <g ref={beam}>
            <line x1={-160} x2={160} stroke="var(--text-secondary)" strokeWidth={5} strokeLinecap="round" />
            <g transform="translate(-160,0)">
              <path d="M0,0 L-44,46 H44 Z" className="how-pan" />
              <rect x={-34} y={12} width={68} height={34} rx={6} fill="var(--c-wind)" />
              <text y={34} textAnchor="middle" className="how-onfill">
                {view.dead ? 0 : fmt(Math.max(0, Math.min(GEN, 500 - (view.f - 50) * 900)))} kW
              </text>
              <text y={66} textAnchor="middle" className="how-label">
                Generation
              </text>
            </g>
            <g transform="translate(160,0)">
              <path d="M0,0 L-44,46 H44 Z" className="how-pan" />
              <rect x={-34} y={12} width={68} height={34} rx={6} fill="var(--c-battery)" />
              <text y={34} textAnchor="middle" className="how-onfill">
                {view.dead ? 0 : fmt(Math.max(0, load - cut))} kW
              </text>
              <text y={66} textAnchor="middle" className="how-label">
                Demand
              </text>
            </g>
          </g>
        </g>
        <Fold />
        <g>
          <rect x={560} y={30} width={26} height={150} rx={6} className="how-scope" />
          <rect x={560} y={y(50.5)} width={26} height={y(49.5) - y(50.5)} fill="var(--st-good)" opacity={0.25} />
          {[
            [50, '50 Hz'],
            [49.2, '49.2 shed deferrable'],
            [48.8, '48.8 shed essential'],
            [47.5, '47.5 blackout'],
          ].map(([hz, l]) => (
            <g key={l}>
              <line x1={554} x2={592} y1={y(hz as number)} y2={y(hz as number)} stroke="var(--text-muted)" />
              <text x={600} y={y(hz as number) + 4} className="how-tiny">
                {l}
              </text>
            </g>
          ))}
          <path d={`M552,${y(Math.max(47.5, view.f))} l-12,-7 v14 Z`} fill={tone} />
          <text x={534} y={y(Math.max(47.5, view.f)) + 6} textAnchor="end" className="how-value" style={{ fill: tone }}>
            {view.dead ? '0.00' : view.f.toFixed(2)} Hz
          </text>
        </g>
        <g transform="translate(740,46)">
          {[
            { l: 'Critical', on: !view.dead },
            { l: 'Essential', on: !view.dead && view.shed < 2 },
            { l: 'Deferrable', on: !view.dead && view.shed < 1 },
          ].map((x, i) => (
            <g key={x.l} transform={`translate(0,${i * 40})`}>
              <circle cx={10} cy={10} r={9} fill={x.on ? '#ffd257' : 'var(--surface-3)'} stroke="var(--border-strong)" />
              <text x={28} y={14} className="how-label">
                {x.l}
              </text>
            </g>
          ))}
        </g>
      </HowPicture>
      <div className="how-try">
        <Slider label="Demand on the island" min={300} max={900} step={10} value={load} display={`${load} kW`} onChange={setLoad} />
        <ToggleRow label="Automatic load shedding" on={auto} onChange={setAuto} />
        <button className="btn" onClick={reset}>
          Start again
        </button>
      </div>
    </HowCard>
  );
}
