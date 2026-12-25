import { fastForward } from '@/sim/engine';
import { injectFault } from '@/sim/faults';
import type { FaultType, SimState } from '@/sim/types';
import { patchAsset, setOverride } from '@/state/actions';
import { pipe, type Change } from './lessons';
import { choices } from './shuffle';

/** Everything a student can point at as the faulty part. */
export const PART_NAMES: Record<string, string> = {
  'pv-1': 'Solar array A (roof)',
  'pv-2': 'Solar array B (ground)',
  'pv-3': 'Solar array C (carport)',
  'inv-1': 'Inverter INV-01',
  'inv-2': 'Inverter INV-02',
  'inv-3': 'Inverter INV-03',
  'wt-1': 'Wind turbine WTG-01',
  'wt-2': 'Wind turbine WTG-02',
  'bess-1': 'Battery BESS-01',
  'dg-1': 'Genset DG-01',
  'dg-2': 'Genset DG-02',
  'tx-1': 'Transformer TX-01 (utility)',
  'tx-2': 'Transformer TX-02 (renewables)',
  'tx-3': 'Transformer TX-03 (consumers)',
  'tx-4': 'Transformer TX-04 (battery)',
  'tx-5': 'Transformer TX-05 (gensets)',
  'cb-01': 'Main breaker CB-01',
  'fd-1': 'Feeder of the hospital',
  'fd-2': 'Feeder of the water pumps',
  'fd-3': 'Feeder of the homes',
  'fd-4': 'Feeder of the commercial centre',
  'fd-5': 'Feeder of the agro plant',
  'fd-6': 'Feeder of the street lights',
  met: 'Irradiance sensor',
  cap: 'Capacitor bank',
};

export interface FaultCase {
  type: FaultType;
  /** Short name, for the instructor only */
  name: string;
  title: string;
  /** What the operator is told */
  call: string;
  /** Parts that can have this fault. The built-in exercise picks one of them. */
  targets: string[];
  /** Other parts to choose from */
  others: string[];
  cause: string;
  notCause: string[];
  action: string;
  notAction: string[];
  /** Where the evidence is, without naming the part */
  hint: string;
  /** Explanation after the diagnosis */
  why: string;
  whyAction: string;
  /** Page that shows the fault, for the look back */
  page: string;
  level: 1 | 2 | 3;
  hour: number;
  setup: Change;
  /** Time the plant runs with the fault before the student arrives */
  settleMin: number;
}

const sky = (v: number) => setOverride('cloudCover', v);
const wind = (v: number) => setOverride('windSpeed', v);
const demand = (v: number) => setOverride('loadMultiplier', v);
const soc = (v: number) => patchAsset('batteries', 'bess-1', { soc: v });
const outage = (on: boolean) => setOverride('gridOutage', on);
const run = (min: number): Change => (s) => fastForward(s, min * 60, 60).state;

export const FAULT_CASES: FaultCase[] = [
  {
    type: 'inv-trip',
    name: 'Inverter tripped',
    title: 'Too little solar',
    call: 'The sky is clear, but the solar plant gives clearly less than it should at this hour. Please find out why.',
    targets: ['inv-1', 'inv-2', 'inv-3'],
    others: ['pv-1', 'pv-2', 'tx-2'],
    cause: 'It has tripped and stands still, although its panels have sun',
    notCause: ['Its cooling fan has failed, so it limits its power', 'The panels in front of it are covered with dust', 'The controller holds it back because there is too much power'],
    action: 'Read the fault code, isolate both sides, then test and restart it',
    notAction: ['Reset it again and again until it stays on', 'Wash the panels in front of it', 'Open the main breaker to protect the site'],
    hint: 'Compare the three solar strings. Which one has direct current available but gives no alternating current?',
    why: 'The array still sees the sun, but the inverter behind it shows a fault and gives 0 kW. The other two strings work normally.',
    whyAction: 'An inverter trips for a reason, such as an insulation fault. Without the fault code you may switch it on to a short circuit.',
    page: '/solar',
    level: 1,
    hour: 10.5,
    setup: pipe(sky(0.05), wind(6)),
    settleMin: 10,
  },
  {
    type: 'feeder-earth',
    name: 'Earth fault on a feeder',
    title: 'Consumers without power',
    call: 'One group of consumers has called. They are without power, while everybody else has light. The utility and the battery look normal.',
    targets: ['fd-2', 'fd-3', 'fd-4', 'fd-5'],
    others: ['tx-3', 'cb-01', 'fd-1', 'fd-6'],
    cause: 'An earth fault: the protection has opened the breaker',
    notCause: ['Load shedding by the controller, because there is not enough power', 'The transformer in front of it is overloaded', 'Somebody has opened the breaker for maintenance'],
    action: 'Keep the breaker open, find and repair the damaged cable, test it, then close',
    notAction: ['Close the breaker again at once to restore the supply', 'Start a genset to give more power', 'Raise the setting of the protection relay'],
    hint: 'Open the page with the consumer feeders and read the state of every breaker. Then read the event log.',
    why: 'The breaker is tripped, not open and not shed. The event log names the earth-fault relay (50N/51N).',
    whyAction: 'Closing on to a fault sends the full fault current through the cable again and can injure people near it. In this plant the breaker simply trips again.',
    page: '/loads',
    level: 1,
    hour: 14,
    setup: pipe(sky(0.3), wind(7)),
    settleMin: 5,
  },
  {
    type: 'wt-trip',
    name: 'Turbine tripped',
    title: 'Half the wind power is missing',
    call: 'There is a good, steady wind, but the wind power is only about half of what I expect.',
    targets: ['wt-1', 'wt-2'],
    others: ['tx-2', 'met', 'inv-1'],
    cause: 'It has tripped, so its rotor stands still',
    notCause: ['Its nacelle does not point into the wind', 'The wind is above the cut-out speed', 'The wind is below the cut-in speed'],
    action: 'Read the alarm, inspect the turbine on site, then reset it',
    notAction: ['Raise the cut-out wind speed', 'Reset it from the office without looking at the alarm', 'Stop the other turbine too, so both are equal'],
    hint: 'Both turbines stand in nearly the same wind. Compare their rotor speed.',
    why: 'One rotor turns, the other stands still with a fault. The wind is between cut-in (3 m/s) and cut-out (25 m/s), so both should run.',
    whyAction: 'A turbine can trip on vibration or an overspeed test. Somebody has to look at it before it runs again.',
    page: '/wind',
    level: 1,
    hour: 11,
    setup: pipe(sky(0.5), wind(9.5)),
    settleMin: 10,
  },
  {
    type: 'dg-nostart',
    name: 'Genset does not start',
    title: 'One engine is missing',
    call: 'The utility has failed and we run as an island. The lights are on, but I have an alarm from the genset house. Which machine has a problem, and what is it?',
    targets: ['dg-1'],
    others: ['dg-2', 'tx-5', 'bess-1', 'cb-01'],
    cause: 'It was called but failed to start',
    notCause: ['Its fuel tank is empty', 'It is cooling down after a normal run', 'The controller keeps it in reserve, because one set is enough'],
    action: 'Lock it out, check the starter battery and the fuel supply, then make a test start',
    notAction: ['Crank it without a pause until it starts', 'Close its breaker so that the network turns the engine', 'Stop the other genset and wait'],
    hint: 'Look at the state of each genset, then at the fuel level. Which one did the controller call first?',
    why: 'The set shows a start failure while its tank is well filled. The controller called the second set instead, so nobody lost power.',
    whyAction: 'A weak starter battery is the most common reason. Endless cranking empties it completely and overheats the starter.',
    page: '/diesel',
    level: 1,
    hour: 21,
    setup: pipe(sky(0.6), wind(4), soc(0.33), outage(true), run(2)),
    settleMin: 25,
  },
  {
    type: 'bess-trip',
    name: 'Battery tripped',
    title: 'Expensive evening',
    call: 'It is evening peak and we buy a lot of power at the highest price. Normally we hardly buy anything at this time. What is wrong?',
    targets: ['bess-1'],
    others: ['cb-01', 'inv-1', 'dg-1', 'tx-3'],
    cause: 'It has tripped, although it still holds enough energy',
    notCause: ['It is empty', 'It has reached the outage reserve and holds the rest back', 'It is waiting for the cheap hours to charge'],
    action: 'Read the alarms of the battery management system and check the converter before a restart',
    notAction: ['Open the battery container and short the cells to reset them', 'Switch the utility off so that the battery must work', 'Order a larger battery'],
    hint: 'Which source normally helps in the evening? Look at its charge and at the power it gives now.',
    why: 'The state of charge is well above the reserve and the price is at its peak, but the power is 0 kW and the status shows a fault.',
    whyAction: 'The battery management system trips to protect the cells. Its log tells if a cell, a contactor or the converter is the reason.',
    page: '/storage',
    level: 1,
    hour: 18,
    setup: pipe(sky(0.4), wind(4), soc(0.82)),
    settleMin: 15,
  },
  {
    type: 'cap-bank',
    name: 'Capacitor bank out of service',
    title: 'A letter from the utility',
    call: 'The utility complains about our power factor. The active power has not changed, but the cable to the consumers carries more current than last week.',
    targets: ['cap'],
    others: ['tx-3', 'tx-1', 'fd-5', 'inv-2'],
    cause: 'It is out of service, so nothing compensates the reactive power',
    notCause: ['The consumers use more active power than before', 'It gives too much reactive power', 'Harmonics from the inverters damage the meter'],
    action: 'Isolate and discharge it, then check its fuses, contactors and capacitors',
    notAction: ['Touch the terminals as soon as it is switched off', 'Shed the largest consumer for good', 'Raise the voltage of the site by 10 %'],
    hint: 'Open the network diagram and follow the reactive power on the 415 V load board. Which part should supply it?',
    why: 'The controller has the correction switched on and the consumers need reactive power, but the bank gives 0 kvar. The power factor falls to about 0.9 or lower.',
    whyAction: 'Capacitors stay charged after switching off. They must be discharged and tested before anybody touches them.',
    page: '/network',
    level: 2,
    hour: 14,
    setup: pipe(sky(0.3), wind(6)),
    settleMin: 10,
  },
  {
    type: 'sync-fail',
    name: 'Sync-check relay blocks',
    title: 'Still an island',
    call: 'The utility came back some time ago and its voltage is healthy, but we are still running as an island. Why do we not reconnect?',
    targets: ['cb-01'],
    others: ['tx-1', 'bess-1', 'dg-1', 'tx-3'],
    cause: 'The sync-check relay gives no permission to close it',
    notCause: ['The five-minute stability timer is still running', 'The utility line still has no voltage', 'An operator has ordered a planned island'],
    action: 'Leave it open, test the relay and its voltage measurement, then synchronise',
    notAction: ['Close it by hand without looking at the synchroscope', 'Bridge the relay contact so that it can close', 'Switch off the battery to end the island'],
    hint: 'The utility must be stable for five minutes. Look at the timer, the time since the return and the event log.',
    why: 'The utility is healthy for more than five minutes and nobody ordered an island. The event log shows that relay 25 gives no permission.',
    whyAction: 'Closing out of step hits the generators and transformers like a short circuit. The relay is there to prevent exactly that.',
    page: '/grid',
    level: 2,
    hour: 11,
    setup: pipe(sky(0.3), wind(7), soc(0.7), outage(true), run(20), outage(false)),
    settleMin: 15,
  },
  {
    type: 'pv-soiling',
    name: 'Dirty solar array',
    title: 'The weak string',
    call: 'No alarm at all, and every machine is running. Still, the solar energy of this week is lower than the forecast. Please have a look.',
    targets: ['pv-1', 'pv-2', 'pv-3'],
    others: ['inv-1', 'inv-2', 'met'],
    cause: 'Its panels are covered with dust, so they give less direct current',
    notCause: ['Its inverter has tripped', 'Its panels are much hotter than the others', 'A cloud shades only this array'],
    action: 'Inspect the panels and wash them early in the morning with clean water',
    notAction: ['Wash the hot panels with cold water at noon', 'Replace the inverter', 'Raise the power limit of the inverter'],
    hint: 'The arrays have different sizes. Divide the power of each one by its rating in kWp and compare the results.',
    why: 'All arrays see the same sun and have a similar temperature, but this one gives far less power per kWp. Its inverter works normally with what it gets.',
    whyAction: 'Cold water on hot glass can break the panels, and hard water leaves lime. Early morning is safe, and no energy is lost.',
    page: '/solar',
    level: 2,
    hour: 11,
    setup: pipe(sky(0.05), wind(6)),
    settleMin: 10,
  },
  {
    type: 'inv-fan',
    name: 'Inverter fan failed',
    title: 'It fades towards noon',
    call: 'In the morning the solar plant was fine. The higher the sun climbs, the more power we lose. There is no trip and no cloud.',
    targets: ['inv-1', 'inv-2', 'inv-3'],
    others: ['pv-1', 'pv-3', 'tx-2'],
    cause: 'Its cooling fan has failed, so it gets hot and limits its power',
    notCause: ['It has tripped and stands still', 'It is smaller than its array and clips the peak as designed', 'The controller holds it back because there is too much power'],
    action: 'Clean the air filter and replace the fan. Until then it may run at reduced power',
    notAction: ['Switch off the temperature protection', 'Spray water on the cabinet', 'Wait for a cloudy week'],
    hint: 'Compare the temperature of the three inverters.',
    why: 'Its temperature is far above the others, and it lowers its output to protect the power transistors.',
    whyAction: 'The protection saves the inverter. The fan and the filter are the cheap parts, so repair these.',
    page: '/solar',
    level: 2,
    hour: 11,
    setup: pipe(sky(0.02), wind(6), soc(0.45)),
    settleMin: 90,
  },
  {
    type: 'tx-cooling',
    name: 'Transformer cooling failed',
    title: 'The hot tank',
    call: 'The night guard says that one transformer is much warmer than the others. Its load is not high. Which one is it, and why?',
    targets: ['tx-2', 'tx-3'],
    others: ['tx-1', 'tx-4', 'tx-5'],
    cause: 'Its cooling has failed, so the oil gets too hot at a normal load',
    notCause: ['It is overloaded', 'It carries too much reactive power', 'It is switched off, and the sun heats it'],
    action: 'Reduce its load, then repair the fans and radiators and take an oil sample',
    notAction: ['Open the tank to let the heat out', 'Add more load to dry the oil', 'Do nothing until it trips'],
    hint: 'Read the oil temperature and the loading together. A hot transformer with a low load is suspicious.',
    why: 'The oil is much hotter than the loading explains. At a similar load, a healthy transformer stays far cooler.',
    whyAction: 'As a rule of thumb, every 6 to 8 °C above the design temperature halves the life of the paper insulation.',
    page: '/grid',
    level: 2,
    hour: 10,
    setup: pipe(sky(0.05), wind(9)),
    settleMin: 240,
  },
  {
    type: 'dg-leak',
    name: 'Fuel leak',
    title: 'The tank that empties itself',
    call: 'The gensets have not run today, yet we must order diesel again. Something does not add up.',
    targets: ['dg-1', 'dg-2'],
    others: ['tx-5', 'bess-1', 'cb-01'],
    cause: 'Its tank or fuel line leaks',
    notCause: ['It has run at low load the whole day', 'Its start has failed', 'Its fuel sensor shows the level of the other tank'],
    action: 'Close the fuel valve, keep flames away, contain the spill and repair the line',
    notAction: ['Fill the tank and observe it for a month', 'Start the engine to use the fuel before it is lost', 'Wash the diesel into the drain'],
    hint: 'Compare the fuel levels of both sets, then their running state. Watch the levels at a higher speed.',
    why: 'The level falls by about 40 litres per hour although the engine stands still. The other tank does not change.',
    whyAction: 'Leaking diesel is a fire risk and poisons the ground water. Stopping the flow comes first.',
    page: '/diesel',
    level: 2,
    hour: 9,
    setup: pipe(sky(0.2), wind(7)),
    settleMin: 360,
  },
  {
    type: 'wt-yaw',
    name: 'Yaw drive stuck',
    title: 'Same wind, different power',
    call: 'Both turbines run and neither has an alarm. But one gives much less than the other in the same wind.',
    targets: ['wt-1', 'wt-2'],
    others: ['met', 'tx-2', 'pv-1'],
    cause: 'Its yaw drive is stuck, so the rotor does not face the wind',
    notCause: ['It has tripped', 'Its cut-in speed is higher', 'The controller holds it back because there is too much power'],
    action: 'Stop and lock the rotor, then inspect the yaw motor and the wind vane',
    notAction: ['Turn the nacelle by hand while the rotor runs', 'Raise the rated power in the settings', 'Exchange the converter'],
    hint: 'Check the power of both turbines at the same wind speed. Then think about which part turns the rotor into the wind.',
    why: 'At a yaw error of 35° the rotor sees only 82 % of the wind speed. Power follows the cube, so little more than half remains.',
    whyAction: 'Nobody works in a nacelle with a turning rotor. The wind vane can be the reason too, because it tells the drive where to go.',
    page: '/wind',
    level: 3,
    hour: 11,
    setup: pipe(sky(0.5), wind(9)),
    settleMin: 10,
  },
  {
    type: 'bess-cooling',
    name: 'Battery cooling failed',
    title: 'Slower and slower',
    call: 'The battery takes less and less charging power, although there is plenty of sun and it is not full. It did not trip.',
    targets: ['bess-1'],
    others: ['tx-4', 'inv-1', 'tx-2', 'cb-01'],
    cause: 'Its cooling has failed, so it limits its power to protect the hot cells',
    notCause: ['It is almost full, so it charges with less power as designed', 'It has lost most of its capacity through ageing', 'There is no surplus to charge with'],
    action: 'Lower its power, repair the air conditioning and watch the cell temperatures',
    notAction: ['Raise the temperature limit in the settings', 'Open the doors of the container and leave', 'Charge with full power to finish quickly'],
    hint: 'Read the temperature of the battery and compare its power with the rated 500 kW.',
    why: 'The cells are far above the comfortable 25 to 35 °C. Above 45 °C the management system cuts the allowed power.',
    whyAction: 'Hot cells age quickly, and very hot cells can go into thermal runaway. Heat has to go out before power goes in.',
    page: '/storage',
    level: 3,
    hour: 9.5,
    setup: pipe(sky(0.02), wind(9), soc(0.3), demand(0.6), patchAsset('batteries', 'bess-1', { temperature: 38 })),
    settleMin: 60,
  },
  {
    type: 'pyranometer',
    name: 'Irradiance sensor stuck',
    title: 'More power than sun',
    call: 'According to the measured sun, our solar plant performs better than physics allows. Which reading can we not trust?',
    targets: ['met'],
    others: ['inv-1', 'pv-1', 'pv-2', 'tx-2'],
    cause: 'It is stuck and shows the same value the whole time',
    notCause: ['A cloud shades only the sensor', 'The panels are better than their rating', 'The inverters report too much power'],
    action: 'Clean and check the sensor and its cable, and compare it with a second instrument',
    notAction: ['Raise the rating of the panels until the numbers fit', 'Ignore the irradiance from now on', 'Switch off the arrays until the values match'],
    hint: 'Watch the measured irradiance for a simulated hour. A real sun never stands still.',
    why: 'The sun climbs, the clear-sky value changes and all three arrays agree with each other, but the measured irradiance stays frozen.',
    whyAction: 'Forecasts and performance checks depend on this sensor. When one reading disagrees with everything else, check the instrument first.',
    page: '/solar',
    level: 3,
    hour: 7.5,
    setup: pipe(sky(0.05), wind(6)),
    settleMin: 180,
  },
];

export const getFaultCase = (type: string) => FAULT_CASES.find((c) => c.type === type);

/** Conditions of the plant when the student arrives. */
export function prepareFault(c: FaultCase, target: string): Change {
  return (s: SimState) => injectFault(c.setup(s), c.type, target);
}

export interface FaultQuestion {
  label: string;
  q: string;
  options: string[];
  correct: number;
  why: string;
  points: number;
}

/** The three questions of a diagnosis. */
export function faultQuestions(c: FaultCase, target: string): FaultQuestion[] {
  const seed = `${c.type}-${target}`;
  const parts = [...new Set([...c.targets, ...c.others])].filter((p) => p !== target).slice(0, 5);
  const name = PART_NAMES[target];
  return [
    { label: 'Where', q: 'Where is the fault?', ...choices(name, parts.map((p) => PART_NAMES[p]), `${seed}-where`), why: c.why, points: 40 },
    { label: 'What', q: `What is wrong with it (${name})?`, ...choices(c.cause, c.notCause, `${seed}-what`), why: `${c.cause}.`, points: 40 },
    { label: 'First action', q: 'What do you do first?', ...choices(c.action, c.notAction, `${seed}-action`), why: c.whyAction, points: 20 },
  ];
}

export const FAULT_POINTS = 100;
export const HINT_COST = 10;
