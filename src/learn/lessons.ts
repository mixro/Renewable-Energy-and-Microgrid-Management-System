import {
  Battery,
  Coins,
  Fuel,
  PlugZap,
  Power,
  Ruler,
  Share2,
  Sun,
  Waves,
  Wind,
  type LucideIcon,
} from 'lucide-react';
import { lineCurrent } from '@/sim/models/reactive';
import type { SimState } from '@/sim/types';
import type { Speed } from '@/state/SimulationContext';
import { patchAsset, setControl, setFeederBreaker, setOverride } from '@/state/actions';
import { fmt } from '@/utils/format';

export type Change = (s: SimState) => SimState;

export interface Question {
  q: string;
  options: string[];
  correct: number;
  why: string;
}

export type LessonControl = 'cloud' | 'wind' | 'demand';

export interface LessonStep {
  title: string;
  text: string;
  /** Page this step happens on */
  page: string;
  /** CSS selector of the thing to look at or operate */
  target?: string;
  /** What the student has to do, with the test that proves it */
  task?: string;
  check?: (now: SimState, at: { search: string }) => boolean;
  /** Carries out the task for the student */
  solve?: Change;
  /** Conditions this step needs */
  enter?: Change;
  controls?: LessonControl[];
  watch?: (s: SimState) => [string, string][];
  question?: Question;
  speed?: Speed;
}

export interface Lesson {
  id: string;
  title: string;
  summary: string;
  goals: string[];
  minutes: number;
  icon: LucideIcon;
  quiz: string;
  hour: number;
  setup: Change;
  steps: LessonStep[];
}

export const pipe =
  (...fns: Change[]): Change =>
  (s) =>
    fns.reduce((x, f) => f(x), s);
const cloud = (v: number | null) => setOverride('cloudCover', v);
const wind = (v: number | null) => setOverride('windSpeed', v);
const outage = (v: boolean) => setOverride('gridOutage', v);
const battery = (patch: Partial<SimState['batteries'][number]>) => patchAsset('batteries', 'bess-1', patch);
const genset = (id: string, patch: Partial<SimState['diesels'][number]>) => patchAsset('diesels', id, patch);
const part = (id: string) => `[data-part="${id}"]`;
const kw = (v: number) => `${fmt(v)} kW`;
const running = (s: SimState) => s.diesels.filter((d) => d.state === 'running').length;
const exchange = (s: SimState): [string, string] => ['Utility', s.grid.breakerClosed ? `${s.grid.powerKW < -0.5 ? 'selling' : 'buying'} ${kw(Math.abs(s.grid.powerKW))}` : 'disconnected'];
const batt = (s: SimState): [string, string] => {
  const b = s.batteries[0];
  return ['Battery', !b.enabled ? 'out of service' : b.mode === 'idle' ? 'resting' : `${b.mode} ${kw(Math.abs(b.powerKW))}`];
};
const former = (s: SimState): [string, string] => ['Voltage set by', { grid: 'utility', battery: 'battery', diesel: 'diesel', none: 'nobody' }[s.bus.formingSource]];
const hz = (s: SimState): [string, string] => ['Frequency', `${s.bus.frequency.toFixed(2)} Hz`];

export const LESSONS: Lesson[] = [
  {
    id: 'follow',
    title: 'Follow the power',
    summary: 'Read the network diagram from the sources to the consumers, then change the weather and the load and see who fills the gap.',
    goals: ['Read a single-line diagram', 'Explain why power in equals power out', 'Name who reacts when the sun goes away'],
    minutes: 8,
    icon: Share2,
    quiz: 'network',
    hour: 10,
    setup: pipe(cloud(0.05), wind(8), battery({ soc: 0.6 })),
    steps: [
      {
        title: 'Sources at the top, consumers at the bottom',
        text: 'Every line in this diagram stands for a three-phase cable. The marks on it move in the direction of the power, and they move faster when more power flows. All sources meet at the thick 11 kV bar in the middle.',
        page: '/network',
        target: part('ring'),
        task: 'Click the 11 kV site ring to open its explanation.',
        check: (_, at) => at.search.includes('part=ring'),
      },
      {
        title: 'Take the sun away',
        text: 'It is mid-morning with a clear sky, so solar gives most of the power. Now bring in thick cloud and watch the other sources.',
        page: '/network',
        target: part('collector'),
        controls: ['cloud'],
        task: 'Move the cloud cover to 95 % or more.',
        check: (s) => s.weather.cloudCover >= 0.94,
        solve: cloud(1),
        watch: (s) => [['Solar', kw(s.flows.pv)], ['Consumers', kw(s.flows.load)], batt(s), exchange(s)],
      },
      {
        title: 'Who filled the gap?',
        text: 'The consumers did not notice anything. Look at the battery and the utility line in the diagram.',
        page: '/network',
        target: part('bess'),
        enter: cloud(1),
        watch: (s) => [batt(s), exchange(s), hz(s)],
        question: {
          q: 'Which source stepped in first when the solar power dropped?',
          options: ['The diesel gensets', 'The battery', 'The capacitor bank', 'Nobody, the consumers received less'],
          correct: 1,
          why: 'The controller uses stored solar energy before it buys from the utility. The gensets stay off while the battery and the utility can cover the demand.',
        },
      },
      {
        title: 'Switch off one consumer',
        text: 'Each consumer feeder has its own breaker, so one part can be isolated for maintenance while the others stay on.',
        page: '/network',
        target: part('fd-5'),
        task: 'Click Agro-processing and open its feeder breaker.',
        check: (s) => s.feeders[4].breaker !== 'closed',
        solve: setFeederBreaker('fd-5', 'open'),
        watch: (s) => [['Consumers', kw(s.flows.load)], batt(s), exchange(s)],
      },
      {
        title: 'Put everything back',
        text: 'The demand fell, so the sources had to give less at the same moment. Now return to normal.',
        page: '/network',
        target: part('fd-5'),
        enter: setFeederBreaker('fd-5', 'open'),
        controls: ['cloud'],
        task: 'Close the breaker again and bring the cloud cover below 20 %.',
        check: (s) => s.feeders[4].breaker === 'closed' && s.weather.cloudCover < 0.21,
        solve: pipe(setFeederBreaker('fd-5', 'closed'), cloud(0.05)),
      },
      {
        title: 'The one rule to remember',
        text: 'Look at the two bars under the diagram. Wires cannot store power, so what goes in always equals what goes out, plus the losses. Everything the controller does serves this rule.',
        page: '/network',
        target: '.balance-row',
        watch: (s) => [
          ['Power in', kw(s.flows.pv + s.flows.wind + s.flows.batteryDischarge + s.flows.gridImport + s.flows.diesel)],
          ['Power out', kw(s.flows.load + s.flows.batteryCharge + s.flows.gridExport + s.flows.losses)],
        ],
      },
    ],
  },
  {
    id: 'solar',
    title: 'From sunlight to 50 Hz',
    summary: 'See how panels and inverters work together, what clouds and heat do to the output, and why power is sometimes thrown away.',
    goals: ['Explain the difference between DC and AC', 'Calculate the effect of cell temperature', 'Explain clipping and curtailment'],
    minutes: 10,
    icon: Sun,
    quiz: 'solar',
    hour: 11.5,
    setup: pipe(cloud(0), wind(5), battery({ soc: 0.55 })),
    steps: [
      {
        title: 'Two kinds of current',
        text: 'Panels give direct current: it flows one way. The network uses alternating current: it changes direction 100 times per second, which is 50 full waves. The inverter translates between them.',
        page: '/solar',
        target: '.how',
        watch: (s) => [['DC from the panels', kw(s.pvArrays.reduce((a, p) => a + p.dcPowerKW, 0))], ['AC to the network', kw(s.flows.pv)]],
      },
      {
        title: 'Bring in the clouds',
        text: 'Thin cloud hardly matters, because scattered light still reaches the panels. Thick cloud does. Move the slider slowly and watch the irradiance.',
        page: '/solar',
        target: '.how',
        controls: ['cloud'],
        task: 'Raise the cloud cover to 85 % or more.',
        check: (s) => s.weather.cloudCover >= 0.84,
        solve: cloud(0.9),
        watch: (s) => [['Irradiance', `${fmt(s.weather.irradiance)} W/m²`], ['Clear sky would give', `${fmt(s.weather.clearSky)} W/m²`], ['Solar output', kw(s.flows.pv)]],
      },
      {
        title: 'Hot panels are weaker',
        text: 'Panels are rated at a cell temperature of 25 °C. In the midday sun the cells reach about 60 °C, and each degree above 25 °C costs 0.35 % of the power.',
        page: '/solar',
        enter: cloud(0),
        watch: (s) => [['Cell temperature', `${s.pvArrays[0].cellTemp.toFixed(0)} °C`], ['Air temperature', `${s.weather.ambientTemp.toFixed(0)} °C`]],
        question: {
          q: 'How much power does a panel lose at a cell temperature of 60 °C, compared with 25 °C?',
          options: ['About 3 %', 'About 12 %', 'About 35 %', 'Nothing, heat helps'],
          correct: 1,
          why: '60 − 25 = 35 degrees. 35 × 0.35 % = 12.25 %. That is why a cool, sunny day beats a hot one.',
        },
      },
      {
        title: 'Lose an inverter',
        text: 'Each array has its own inverter. When one stops, the panels behind it still see the sun, but their power has no way out.',
        page: '/solar',
        target: '[aria-label^="INV-02"]',
        task: 'Switch off INV-02.',
        check: (s) => !s.inverters[1].enabled,
        solve: patchAsset('inverters', 'inv-2', { enabled: false }),
        watch: (s) => [['Solar output', kw(s.flows.pv)], ['DC ready at array B', kw(s.pvArrays[1].dcPowerKW)], batt(s)],
      },
      {
        title: 'Why the inverter is smaller than the array',
        text: 'Array A has 400 kWp of panels on a 350 kW inverter. On a very bright, cool day the inverter cuts off the top. This is called clipping.',
        page: '/solar',
        enter: patchAsset('inverters', 'inv-2', { enabled: true }),
        question: {
          q: 'Why do designers accept clipping?',
          options: [
            'Because clipping makes the panels last longer',
            'Because panels rarely reach their rating, so a smaller inverter is cheaper and better used',
            'Because the network cannot carry 400 kW',
            'Because the inverter would trip at night',
          ],
          correct: 1,
          why: 'Heat, dirt and the angle of the sun keep the panels below their rating for almost the whole year. The few hours of clipping cost less than a bigger inverter.',
        },
      },
      {
        title: 'Power that nobody can use',
        text: 'Now the battery is full, demand is low and selling to the utility is blocked. The controller has to hold solar power back. This is called curtailment.',
        page: '/grid',
        target: '[aria-label="Allow export to grid"]',
        enter: pipe(battery({ soc: 0.95 }), setOverride('loadMultiplier', 0.75), setControl('exportAllowed', false)),
        task: 'Turn on "Allow export to grid" and see the held-back power disappear.',
        check: (s) => s.controls.exportAllowed,
        solve: setControl('exportAllowed', true),
        watch: (s) => [['Held back', kw(s.flows.curtailed)], exchange(s), ['Battery charge', `${fmt(s.batteries[0].soc * 100)} %`]],
      },
    ],
  },
  {
    id: 'wind',
    title: 'Why wind is so uneven',
    summary: 'Use the cube law to explain why a little more wind gives a lot more power, and why turbines stop in a storm.',
    goals: ['Apply the cube law', 'Read a power curve', 'Explain cut-in, rated and cut-out speed'],
    minutes: 8,
    icon: Wind,
    quiz: 'wind',
    hour: 14,
    setup: pipe(wind(6), cloud(0.3)),
    steps: [
      {
        title: 'A gentle wind',
        text: 'The wind is fixed at 6 m/s. Remember the output of the turbines, because you will compare it in the next step.',
        page: '/wind',
        target: '.how',
        watch: (s) => [['Wind', `${s.weather.windSpeed.toFixed(1)} m/s`], ['Output of WTG-01', kw(s.turbines[0].powerKW)]],
      },
      {
        title: 'Double the wind',
        text: 'Twice the wind brings twice the air per second, and each kilogram of that air carries four times the energy.',
        page: '/wind',
        target: '.how',
        controls: ['wind'],
        task: 'Raise the wind to 12 m/s.',
        check: (s) => s.weather.windSpeed >= 11.9 && s.weather.windSpeed < 20,
        solve: wind(12),
        watch: (s) => [['Wind', `${s.weather.windSpeed.toFixed(1)} m/s`], ['Output of WTG-01', kw(s.turbines[0].powerKW)]],
      },
      {
        title: 'The cube law',
        text: 'Twice the air and four times the energy in it. Multiply the two.',
        page: '/wind',
        enter: wind(12),
        question: {
          q: 'By how much does the power in the wind grow when its speed doubles?',
          options: ['2 times', '4 times', '8 times', '16 times'],
          correct: 2,
          why: 'Power grows with the cube of the speed: 2 × 2 × 2 = 8. The turbine here gained about nine times, because part of the first wind is needed just to start turning.',
        },
      },
      {
        title: 'Too much wind',
        text: 'Above 12 m/s the blades pitch and the output stays at 150 kW. In a storm the forces would become dangerous, so the turbine turns its blades out of the wind and stops.',
        page: '/wind',
        target: '.how',
        controls: ['wind'],
        task: 'Raise the wind above 25 m/s until both turbines are parked. WTG-02 stands in the wake of WTG-01 and sees 6 % less wind.',
        check: (s) => s.turbines.every((t) => t.status === 'stopped'),
        solve: wind(28),
        watch: (s) => s.turbines.map((t) => [t.name.split(' ·')[0], t.status === 'stopped' ? 'parked' : kw(t.powerKW)] as [string, string]),
      },
      {
        title: 'What a storm means for the operator',
        text: 'The output fell from full power to zero within moments. The other sources had to replace 300 kW at once.',
        page: '/network',
        target: part('tx-2'),
        enter: wind(28),
        controls: ['wind'],
        task: 'Bring the wind back to between 8 and 14 m/s and check that both turbines generate.',
        check: (s) => s.turbines.every((t) => t.powerKW > 5) && s.weather.windSpeed <= 14,
        solve: wind(10),
        watch: (s) => [['Wind power', kw(s.flows.wind)], batt(s), exchange(s)],
      },
      {
        title: 'Why there is a converter',
        text: 'Look at the generator wave and the output wave in the picture on the wind page.',
        page: '/wind',
        target: '.how',
        enter: wind(10),
        question: {
          q: 'Why is the generator not connected directly to the 50 Hz network?',
          options: ['Its voltage is too low', 'Its frequency changes with the speed of the rotor', 'It produces direct current', 'The cable to the ground is too long'],
          correct: 1,
          why: 'The rotor speeds up and slows down with the wind to catch the most energy. The converter turns that changing frequency into a steady 50 Hz.',
        },
      },
    ],
  },
  {
    id: 'battery',
    title: 'What the battery is for',
    summary: 'Charge it, drain it, and decide how much energy to keep back for a bad day.',
    goals: ['Explain state of charge and reserve', 'Compare dispatch strategies', 'Calculate storage losses'],
    minutes: 10,
    icon: Battery,
    quiz: 'battery',
    hour: 10.5,
    setup: pipe(cloud(0), wind(7), battery({ soc: 0.5 })),
    steps: [
      {
        title: 'Storing the surplus',
        text: 'Sun and wind give more than the consumers need, so the difference goes into the battery. In the picture, lithium ions move into the graphite.',
        page: '/storage',
        target: '.how',
        watch: (s) => [['Sun and wind', kw(s.flows.pv + s.flows.wind)], ['Consumers', kw(s.flows.load)], batt(s)],
      },
      {
        title: 'Using it again',
        text: 'Create a shortage and see the ions and the current turn around.',
        page: '/storage',
        target: '.how',
        controls: ['cloud'],
        task: 'Raise the cloud cover until the battery discharges.',
        check: (s) => s.batteries[0].mode === 'discharging',
        solve: cloud(1),
        watch: (s) => [['Sun and wind', kw(s.flows.pv + s.flows.wind)], ['Consumers', kw(s.flows.load)], batt(s)],
      },
      {
        title: 'Keep something back',
        text: 'The outage reserve is energy the controller will not touch while the utility is connected. The amber mark on the gauge shows it.',
        page: '/storage',
        target: '.field input[type="range"]',
        enter: cloud(1),
        task: 'Raise the outage reserve above the present state of charge, so that the battery stops discharging.',
        check: (s) => s.controls.reserveSoc > s.batteries[0].soc && s.batteries[0].mode !== 'discharging',
        solve: setControl('reserveSoc', 0.7),
        watch: (s) => [['State of charge', `${fmt(s.batteries[0].soc * 100)} %`], ['Reserve', `${fmt(s.controls.reserveSoc * 100)} %`], batt(s), exchange(s)],
      },
      {
        title: 'The price of safety',
        text: 'With a high reserve the site buys more from the utility on normal days. With a low reserve it has little left when the grid fails.',
        page: '/storage',
        question: {
          q: 'The battery holds 1,200 kWh. The reserve is 30 % and the lower limit is 10 %. How long can the reserve feed 240 kW of critical and essential load?',
          options: ['About 15 minutes', 'About 1 hour', 'About 3 hours', 'About 5 hours'],
          correct: 1,
          why: 'Between 30 % and 10 % there are 20 % of 1,200 kWh, which is 240 kWh. At 240 kW that lasts one hour, long enough to start a genset many times over.',
        },
      },
      {
        title: 'A different strategy',
        text: 'The resilience strategy keeps the battery at 80 % or more, and it even buys energy to get there. A hospital might choose this before a storm.',
        page: '/storage',
        target: '.segmented',
        enter: pipe(cloud(0.6), setControl('reserveSoc', 0.3), battery({ soc: 0.5 })),
        task: 'Choose the resilience strategy under "Dispatch strategy".',
        check: (s) => s.controls.strategy === 'resilience',
        solve: setControl('strategy', 'resilience'),
        watch: (s) => [batt(s), exchange(s)],
      },
      {
        title: 'Storing is not free',
        text: 'The round-trip efficiency of this battery is 92 %. The rest becomes heat in the cells and the converter.',
        page: '/storage',
        enter: setControl('strategy', 'self-consumption'),
        question: {
          q: 'You put 500 kWh into the battery. How much comes back?',
          options: ['500 kWh', '460 kWh', '420 kWh', '92 kWh'],
          correct: 1,
          why: '500 × 0.92 = 460 kWh. Using solar power directly is always better than storing it first.',
        },
      },
    ],
  },
  {
    id: 'reactive',
    title: 'Current that does no work',
    summary: 'Switch off the capacitor bank and find out why the cables get hotter although nobody uses more energy.',
    goals: ['Tell active from reactive power', 'Use the power factor in a calculation', 'Explain what capacitors do'],
    minutes: 8,
    icon: Waves,
    quiz: 'network',
    hour: 9.5,
    setup: pipe(cloud(0.2), wind(7)),
    steps: [
      {
        title: 'Two kinds of power',
        text: 'Active power (kW) does the work. Reactive power (kvar) swings back and forth to magnetise motors and transformers. Both need space in the cable. The power factor tells how much of the current does useful work.',
        page: '/network',
        target: part('capbank'),
        watch: (s) => [['Active', kw(s.flows.load)], ['Loads draw', `${fmt(s.reactive.load)} kvar`], ['Capacitors give', `${fmt(s.reactive.capacitor)} kvar`], ['Power factor', s.reactive.powerFactor.toFixed(2)]],
      },
      {
        title: 'Switch the capacitors off',
        text: 'Without capacitors, all reactive power has to come from the utility, through two transformers and all the cables.',
        page: '/network',
        target: part('capbank'),
        task: 'Click the capacitor bank and switch it off.',
        check: (s) => !s.controls.pfCorrection,
        solve: setControl('pfCorrection', false),
        watch: (s) => [
          ['Active', kw(s.flows.load)],
          ['Power factor', s.reactive.powerFactor.toFixed(2)],
          ['Current at the load board', `${fmt(lineCurrent(s.flows.load, s.reactive.source, 0.415 * Math.max(0.01, s.bus.voltagePu)))} A`],
          ['Losses', `${fmt(s.flows.losses, 1)} kW`],
          ['Voltage', `${fmt(s.bus.voltagePu * 415)} V`],
        ],
      },
      {
        title: 'What changed?',
        text: 'Compare the readings with the ones before. The consumers still use the same active power.',
        page: '/network',
        enter: setControl('pfCorrection', false),
        watch: (s) => [['Power factor', s.reactive.powerFactor.toFixed(2)], ['Losses', `${fmt(s.flows.losses, 1)} kW`], ['Voltage', `${fmt(s.bus.voltagePu * 415)} V`]],
        question: {
          q: 'What happened when the capacitors were switched off?',
          options: [
            'The consumers used more energy',
            'The current rose, so losses went up and the voltage went down',
            'The frequency fell',
            'The solar output dropped',
          ],
          correct: 1,
          why: 'The same kW with a lower power factor needs more ampere. Losses grow with the square of the current, and the longer way of the reactive power pulls the voltage down.',
        },
      },
      {
        title: 'Calculate it',
        text: 'Apparent power S (kVA) = active power P (kW) divided by the power factor. A transformer is rated in kVA, because the total current heats it.',
        page: '/grid',
        question: {
          q: 'A factory needs 400 kW at a power factor of 0.80. How large must its transformer be at least?',
          options: ['320 kVA', '400 kVA', '500 kVA', '800 kVA'],
          correct: 2,
          why: '400 ÷ 0.80 = 500 kVA. With capacitors that raise the power factor to 0.98, about 408 kVA would be enough.',
        },
      },
      {
        title: 'Switch them on again',
        text: 'The automatic controller adds steps of 25 kvar until the power factor reaches the target.',
        page: '/grid',
        target: '[aria-label="Capacitor bank on automatic"]',
        enter: setControl('pfCorrection', false),
        task: 'Turn the capacitor bank back to automatic.',
        check: (s) => s.controls.pfCorrection,
        solve: setControl('pfCorrection', true),
        watch: (s) => [['Power factor', s.reactive.powerFactor.toFixed(2)], ['Losses', `${fmt(s.flows.losses, 1)} kW`]],
      },
    ],
  },
  {
    id: 'island',
    title: 'The night the grid fails',
    summary: 'Cut the utility line at the evening peak, see the battery take over in a blink, and bring the two networks back together.',
    goals: ['Explain islanding and grid-forming', 'Read a frequency transient', 'List the conditions for synchronising'],
    minutes: 12,
    icon: PlugZap,
    quiz: 'island',
    hour: 18,
    setup: pipe(wind(9), cloud(0.3), battery({ soc: 0.85 })),
    steps: [
      {
        title: 'Who sets the pace?',
        text: 'It is 18:00 and everybody is cooking. The utility sets the voltage and the 50 Hz, and every converter on site follows it. CB-01 is the only link between the two worlds.',
        page: '/network',
        target: part('cb-1'),
        watch: (s) => [former(s), hz(s), batt(s)],
      },
      {
        title: 'Cut the line',
        text: 'A tree falls on the 33 kV line. Watch CB-01, the battery and the lamps of the consumers.',
        page: '/network',
        target: part('utility'),
        task: 'Click the utility line and simulate a grid failure.',
        check: (s) => !s.grid.available,
        solve: outage(true),
        watch: (s) => [former(s), hz(s), batt(s), ['Without supply', kw(s.flows.unserved)]],
      },
      {
        title: 'The battery leads',
        text: 'The relay opened CB-01 within 80 ms. The battery converter stopped following and started to form the voltage by itself. Solar and wind inverters now follow the battery.',
        page: '/network',
        target: part('bess'),
        enter: outage(true),
        watch: (s) => [former(s), hz(s), batt(s)],
        question: {
          q: 'Why must CB-01 open when the utility fails?',
          options: [
            'To save energy in the battery',
            'So the site does not feed the dead line, where people may be working, and does not try to supply the whole town',
            'Because the breaker needs electricity to stay closed',
            'To switch off the hospital safely',
          ],
          correct: 1,
          why: 'Repair crews expect a dead line. A microgrid that keeps feeding it could kill someone. It would also be overloaded at once.',
        },
      },
      {
        title: 'The scar in the frequency',
        text: 'The frequency chart shows the moment of the change: a short dip, then a new balance. In an island the frequency also moves a little with the load. This is called droop.',
        page: '/grid',
        target: '.span-2.card',
        enter: outage(true),
        watch: (s) => [hz(s), ['Battery load', `${fmt((s.batteries[0].powerKW / s.batteries[0].maxDischargeKW) * 100)} %`]],
      },
      {
        title: 'The utility returns',
        text: 'The line is repaired. The breaker does not close at once. The relay first watches the utility for five minutes to be sure it is stable.',
        page: '/network',
        target: part('utility'),
        enter: outage(true),
        task: 'Click the utility line and bring the grid back.',
        check: (s) => s.grid.available,
        solve: outage(false),
        watch: (s) => [['CB-01', s.grid.breakerClosed ? 'closed' : 'open'], ['Stable for', `${fmt(s.grid.resyncTimerS)} of 300 s`]],
      },
      {
        title: 'Back in step',
        text: 'Before closing, voltage, frequency and phase angle must match on both sides. The battery moves its own wave until it runs exactly in step with the utility.',
        page: '/network',
        target: part('cb-1'),
        enter: outage(false),
        task: 'Wait until CB-01 closes.',
        check: (s) => s.grid.breakerClosed,
        solve: (s) => ({ ...s, grid: { ...s.grid, resyncTimerS: 300 } }),
        watch: (s) => [['Stable for', `${fmt(s.grid.resyncTimerS)} of 300 s`], former(s)],
      },
      {
        title: 'Your turn at the breaker',
        text: 'In real control rooms, operators practise this by hand. Use the trainer: bring the difference below 0.10 Hz and close when the pointer is at the top.',
        page: '/grid',
        target: '.how',
      },
    ],
  },
  {
    id: 'diesel',
    title: 'When the battery is not enough',
    summary: 'Run a long outage, see the gensets start by themselves, and decide who loses power first.',
    goals: ['Describe the genset start sequence', 'Explain load priorities', 'Explain minimum genset loading'],
    minutes: 10,
    icon: Fuel,
    quiz: 'diesel',
    hour: 19,
    setup: pipe(wind(3.5), battery({ soc: 0.37 })),
    steps: [
      {
        title: 'A long, calm night',
        text: 'There is no sun, hardly any wind, and the grid has just failed. The battery carries everyone, but its charge is close to the 30 % reserve.',
        page: '/network',
        target: part('dg-1'),
        enter: outage(true),
        speed: 300,
        task: 'Wait until the controller starts a genset.',
        check: (s) => running(s) > 0,
        solve: battery({ soc: 0.29 }),
        watch: (s) => [['State of charge', `${(s.batteries[0].soc * 100).toFixed(1)} %`], batt(s), ['Gensets running', String(running(s))]],
      },
      {
        title: 'From standstill to full power',
        text: 'The engine cranks, warms up, reaches 1,500 rpm and closes its breaker. That takes about 45 seconds, and only the battery made this gap invisible.',
        page: '/diesel',
        target: '.how',
        watch: (s) => [['Gensets running', String(running(s))], ['Fuel burn', `${fmt(s.diesels.reduce((a, d) => a + d.fuelRateLph, 0))} L/h`]],
        question: {
          q: 'Why should a diesel genset not run for hours at 10 % load?',
          options: [
            'The generator would spin too fast',
            'The engine stays too cool, soot builds up, and it burns much more fuel per kWh',
            'The battery would overcharge at once',
            'The frequency would drop below 47 Hz',
          ],
          correct: 1,
          why: 'Low load leaves unburnt fuel and soot in the engine (wet stacking). That is why the controller keeps each set above 30 % and uses spare power to charge the battery.',
        },
      },
      {
        title: 'Not enough for everyone',
        text: 'Genset DG-02 is in repair. If the battery also goes, only 300 kW remain for more than 400 kW of demand.',
        page: '/network',
        target: part('bess'),
        enter: pipe(outage(true), genset('dg-2', { enabled: false }), genset('dg-1', { state: 'running' })),
        task: 'Take the battery out of service and see which feeders are shed.',
        check: (s) => !s.batteries[0].enabled && s.feeders.some((f) => f.shed) && s.bus.mode === 'islanded',
        solve: battery({ enabled: false }),
        watch: (s) => [
          ['Genset', kw(s.flows.diesel)],
          ['Shed', s.feeders.filter((f) => f.shed).map((f) => f.name).join(', ') || 'nobody'],
        ],
      },
      {
        title: 'Who goes first?',
        text: 'The coloured line on top of each consumer shows its class. Look at which lamps are dark.',
        page: '/network',
        target: part('fd-1'),
        enter: pipe(outage(true), battery({ enabled: false }), genset('dg-2', { enabled: false }), genset('dg-1', { state: 'running' })),
        question: {
          q: 'In which order does the controller shed load?',
          options: ['Critical, essential, deferrable', 'The largest feeder first, whatever it is', 'Deferrable, essential, never critical', 'All feeders a little'],
          correct: 2,
          why: 'Work that can wait goes first. The hospital and the water pumps are never shed, even when everyone else is dark.',
        },
      },
      {
        title: 'Bring them back',
        text: 'With the battery back, there is enough power for everyone again.',
        page: '/network',
        target: part('bess'),
        enter: pipe(outage(true), battery({ enabled: false, soc: 0.45 }), genset('dg-2', { enabled: false }), genset('dg-1', { state: 'running' })),
        task: 'Put the battery back in service until every feeder is supplied.',
        check: (s) => s.batteries[0].enabled && s.feeders.every((f) => !f.shed),
        solve: battery({ enabled: true }),
        watch: (s) => [['Without supply', kw(s.flows.unserved)], batt(s), ['Genset', kw(s.flows.diesel)]],
      },
    ],
  },
  {
    id: 'blackstart',
    title: 'Start from darkness',
    summary: 'Black out the site on purpose, then rebuild the network step by step with your own hands.',
    goals: ['Explain why solar alone cannot restart a dead network', 'Carry out a black start in the right order'],
    minutes: 12,
    icon: Power,
    quiz: 'island',
    hour: 20,
    setup: pipe(wind(6), battery({ enabled: false, soc: 0.6 }), setControl('dieselAutoStart', false)),
    steps: [
      {
        title: 'A bad moment',
        text: 'The battery is out for maintenance and the automatic start of the gensets is switched off. Right now only the utility holds the voltage.',
        page: '/network',
        target: part('ring'),
        watch: (s) => [former(s), batt(s)],
        question: {
          q: 'What will happen if the utility fails now?',
          options: ['The wind turbines keep the site running', 'Everything goes dark', 'The capacitors take over', 'Only the critical feeders stay on'],
          correct: 1,
          why: 'Wind and solar converters here only follow an existing voltage. With nobody to form one, they switch off, and the whole site is dead.',
        },
      },
      {
        title: 'Black',
        text: 'Go ahead. This is a simulation, so nobody gets hurt.',
        page: '/network',
        target: part('utility'),
        task: 'Click the utility line and simulate a grid failure.',
        check: (s) => s.bus.mode === 'blackout',
        solve: outage(true),
        watch: (s) => [former(s), hz(s), ['Without supply', kw(s.flows.unserved)]],
      },
      {
        title: 'First light',
        text: 'A genset has its own starter battery, so it can start on a dead network and form a new voltage. One set gives 300 kW, so the controller connects the important feeders first.',
        page: '/network',
        target: part('dg-1'),
        enter: outage(true),
        task: 'Click Diesel 1 and start it by hand. Wait until the ring has voltage.',
        check: (s) => s.bus.mode === 'islanded',
        solve: genset('dg-1', { control: 'manual-on', state: 'starting', stateTimerS: 40 }),
        watch: (s) => [former(s), hz(s), ['Genset 1', s.diesels[0].state], ['Without supply', kw(s.flows.unserved)]],
      },
      {
        title: 'More power',
        text: 'Some feeders are still dark. The second set must run at the same frequency before its breaker closes.',
        page: '/network',
        target: part('dg-2'),
        enter: pipe(outage(true), genset('dg-1', { control: 'manual-on', state: 'running' })),
        task: 'Start Diesel 2 and wait until every feeder is supplied.',
        check: (s) => running(s) === 2 && s.feeders.every((f) => !f.shed),
        solve: genset('dg-2', { control: 'manual-on', state: 'starting', stateTimerS: 40 }),
        watch: (s) => [['Gensets running', String(running(s))], ['Without supply', kw(s.flows.unserved)], ['Fuel burn', `${fmt(s.diesels.reduce((a, d) => a + d.fuelRateLph, 0))} L/h`]],
      },
      {
        title: 'Hand over to the battery',
        text: 'The maintenance is finished. The battery joins the running network and takes over the lead, because its converter reacts much faster than an engine.',
        page: '/network',
        target: part('bess'),
        enter: pipe(outage(true), genset('dg-1', { control: 'manual-on', state: 'running' }), genset('dg-2', { control: 'manual-on', state: 'running' })),
        task: 'Put the battery back in service.',
        check: (s) => s.bus.formingSource === 'battery',
        solve: battery({ enabled: true }),
        watch: (s) => [former(s), batt(s)],
      },
      {
        title: 'Reconnect and tidy up',
        text: 'A black start is only finished when the site is ready for the next failure. A genset left in manual keeps burning fuel and cannot respond to the controller.',
        page: '/diesel',
        target: '[aria-label="Auto-start armed"]',
        enter: pipe(outage(false), battery({ enabled: true })),
        task: 'Set both gensets to auto and arm the automatic start again.',
        check: (s) => s.diesels.every((d) => d.control === 'auto') && s.controls.dieselAutoStart,
        solve: pipe(genset('dg-1', { control: 'auto' }), genset('dg-2', { control: 'auto' }), setControl('dieselAutoStart', true)),
        watch: (s) => [['CB-01', s.grid.breakerClosed ? 'closed' : `closes in ${fmt(300 - s.grid.resyncTimerS)} s`], ...s.diesels.map((d) => [d.name.split(' ·')[0], `${d.control}, ${d.state}`] as [string, string])],
      },
    ],
  },
  {
    id: 'economics',
    title: 'Cheaper by planning ahead',
    summary: 'Use prices, strategies and the forecast to run the same plant at a lower cost.',
    goals: ['Read a time-of-use tariff', 'Calculate the value of shifting energy', 'Read a forecast band'],
    minutes: 10,
    icon: Coins,
    quiz: 'economics',
    hour: 17,
    setup: pipe(battery({ soc: 0.8 }), cloud(0.4)),
    steps: [
      {
        title: 'The price changes with the clock',
        text: 'The utility charges more when everybody wants power. The bars show the price for each hour, and the bright one is now.',
        page: '/grid',
        target: '[aria-label="tariff 17h"]',
        watch: (s) => [['Price now', `$${s.grid.tariff.toFixed(2)} per kWh`], exchange(s)],
      },
      {
        title: 'What is one shifted kWh worth?',
        text: 'At night a kWh costs $0.09. At the evening peak it costs $0.28. The battery returns 92 % of what you put in.',
        page: '/storage',
        question: {
          q: 'You charge 100 kWh at night and use them at the peak. How much do you save?',
          options: ['About $9', 'About $17', 'About $28', 'About $92'],
          correct: 1,
          why: 'You pay 100 × $0.09 = $9.00. You get 92 kWh back and avoid 92 × $0.28 = $25.76. The difference is $16.76.',
        },
      },
      {
        title: 'Let the controller do it',
        text: 'The cost-optimal strategy charges in the cheap hours before 05:00 and discharges between 17:00 and 21:00.',
        page: '/storage',
        target: '.segmented',
        task: 'Choose the cost-optimal strategy.',
        check: (s) => s.controls.strategy === 'cost-optimal',
        solve: setControl('strategy', 'cost-optimal'),
        watch: (s) => [batt(s), exchange(s), ['Price now', `$${s.grid.tariff.toFixed(2)}`]],
      },
      {
        title: 'Look into tomorrow',
        text: 'The solid line is the best estimate. The band shows where the real value will probably be. It gets wider with time, because the weather gets harder to predict.',
        page: '/forecast',
        question: {
          q: 'The band runs from P10 to P90. What does that mean?',
          options: [
            'The plant runs between 10 % and 90 % load',
            'In about 8 of 10 cases the real value falls inside the band',
            'The forecast is 90 % wrong',
            'The value changes by 10 to 90 kW',
          ],
          correct: 1,
          why: 'One case in ten ends below P10 and one in ten ends above P90. A careful operator plans the reserve for the low side.',
        },
      },
      {
        title: 'Compare the strategies',
        text: 'This page runs the coming days three times with the same weather, once for each strategy. Run the comparison, then look at cost, CO₂ and unserved energy. The cheapest strategy is not always the safest one.',
        page: '/analytics',
      },
    ],
  },
  {
    id: 'sizing',
    title: 'Design your own microgrid',
    summary: 'Size solar, battery and gensets with short calculations, then test your design against the present plant.',
    goals: ['Estimate daily solar energy', 'Size a battery for a given time', 'Apply the N+1 rule'],
    minutes: 12,
    icon: Ruler,
    quiz: 'design',
    hour: 12,
    setup: cloud(0.2),
    steps: [
      {
        title: 'Start with the energy',
        text: 'A simple estimate: solar energy per day = panel rating × full sun hours × 0.8 for all losses. This site gets about 5 full sun hours per day.',
        page: '/config',
        question: {
          q: 'How much energy do 900 kWp of panels give on an average day?',
          options: ['About 900 kWh', 'About 3,600 kWh', 'About 7,200 kWh', 'About 21,600 kWh'],
          correct: 1,
          why: '900 × 5 × 0.8 = 3,600 kWh. The town uses roughly 10,000 kWh per day, so solar alone covers about a third.',
        },
      },
      {
        title: 'Then the battery',
        text: 'Energy (kWh) says how long it lasts. Power (kW) says how much it can feed at once. You need both. Only 85 % of the capacity is used, between 10 % and 95 %.',
        page: '/config',
        question: {
          q: 'The critical load is 190 kW and must run for 4 hours on the battery. Which size fits best?',
          options: ['200 kWh with 200 kW', '760 kWh with 100 kW', '900 kWh with 250 kW', '4,000 kWh with 190 kW'],
          correct: 2,
          why: '190 kW × 4 h = 760 kWh. Divided by 0.85 this gives 894 kWh. The converter must be larger than 190 kW, so 250 kW is right.',
        },
      },
      {
        title: 'Then the reserve',
        text: 'The N+1 rule: the site must cope when its largest unit fails. This plant has two gensets of 300 kW. One of them can carry the critical and part of the essential load.',
        page: '/config',
        question: {
          q: 'A clinic needs 300 kW at all times. Which set of gensets follows the N+1 rule?',
          options: ['1 × 300 kW', '2 × 150 kW', '3 × 150 kW', '1 × 600 kW'],
          correct: 2,
          why: 'With 3 × 150 kW you can lose any one set and still have 300 kW. One large set, however big, leaves nothing when it fails.',
        },
      },
      {
        title: 'Test your design',
        text: 'Change one value at a time, such as a larger battery, and run the comparison against the present plant. Look at self-sufficiency, cost and unserved energy. Then ask what the change would cost to build.',
        page: '/config',
      },
      {
        title: 'What you can do now',
        text: 'You can read the network, explain every part, run it as an island, restart it from darkness and size a new one. Take the quizzes and the fault finding exercises to prove it.',
        page: '/learn',
      },
    ],
  },
];

export const getLesson = (id: string) => LESSONS.find((l) => l.id === id);
