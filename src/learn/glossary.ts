export interface Term {
  term: string;
  text: string;
  formula?: string;
  page?: string;
}

export const GLOSSARY: { group: string; terms: Term[] }[] = [
  {
    group: 'Power and energy',
    terms: [
      { term: 'Power (kW)', text: 'How fast energy is used or made at this moment. A kettle needs about 2 kW.', formula: 'P = √3 · V · I · cos φ' },
      { term: 'Energy (kWh)', text: 'Power multiplied by time. 2 kW for half an hour is 1 kWh. This is what the utility bills.', formula: 'E = P · t' },
      { term: 'Apparent power (kVA)', text: 'The total load on a cable or transformer, active and reactive together.', formula: 'S = √(P² + Q²)' },
      { term: 'Reactive power (kvar)', text: 'Power that swings back and forth to build magnetic fields. It does no work, but it takes up room in the cables.', page: '/grid' },
      { term: 'Power factor', text: 'The part of the current that does useful work. 1.00 is ideal. Below 0.95 many utilities charge extra.', formula: 'cos φ = P / S', page: '/grid' },
      { term: 'Load factor and capacity factor', text: 'Average power divided by the highest possible power. A solar plant reaches about 20 %, a good wind site 35 %.' },
    ],
  },
  {
    group: 'Network',
    terms: [
      { term: 'Single-line diagram', text: 'A drawing that shows a three-phase network with one line per circuit.', page: '/network' },
      { term: 'Busbar', text: 'A solid conductor where several circuits meet.', page: '/network' },
      { term: 'Transformer', text: 'Changes the voltage. The current changes the other way round, so the power stays the same apart from small losses.', formula: 'V₁ / V₂ = I₂ / I₁', page: '/grid' },
      { term: 'Circuit breaker', text: 'A switch that can interrupt a fault current. A relay tells it when to open.', page: '/network' },
      { term: 'Frequency', text: 'How many waves per second the voltage makes. 50 Hz means supply and demand are in balance.', page: '/loads' },
      { term: 'Droop', text: 'A source gives more power when the frequency falls. This lets several sources share a load without talking to each other.' },
      { term: 'Point of common coupling', text: 'The place where the microgrid meets the utility. Here it is CB-01.' },
    ],
  },
  {
    group: 'Sources and storage',
    terms: [
      { term: 'Irradiance (W/m²)', text: 'The power of the sunlight on one square metre. Bright sun gives about 1,000 W/m².', page: '/solar' },
      { term: 'kWp', text: 'The output of a panel in test conditions: 1,000 W/m² and a cell temperature of 25 °C.', page: '/solar' },
      { term: 'MPPT', text: 'Maximum power point tracking. The inverter keeps searching for the voltage at which the panels give the most power.', page: '/solar' },
      { term: 'Clipping', text: 'Power lost because the inverter is smaller than the panels on a very bright day.', page: '/solar' },
      { term: 'Curtailment', text: 'Power held back on purpose, because nobody can use, store or buy it.', page: '/solar' },
      { term: 'Cube law', text: 'The power in the wind grows with the third power of its speed.', formula: 'P = ½ · ρ · A · v³ · Cp', page: '/wind' },
      { term: 'State of charge', text: 'How full the battery is, in percent.', page: '/storage' },
      { term: 'Round-trip efficiency', text: 'The share of the stored energy that comes back out. Lithium systems reach about 90 %.', page: '/storage' },
      { term: 'Specific fuel consumption', text: 'Litres of diesel per kWh. It gets worse at low load.', page: '/diesel' },
    ],
  },
  {
    group: 'Operation',
    terms: [
      { term: 'Energy management system (EMS)', text: 'The controller that decides every moment which source runs and which load can wait.', page: '/' },
      { term: 'Islanding', text: 'Running the microgrid without the utility, planned or after a failure.', page: '/network' },
      { term: 'Grid-forming', text: 'A source that makes its own voltage and frequency. An island needs at least one.', page: '/storage' },
      { term: 'Grid-following', text: 'A source that measures an existing voltage and pushes current in step with it. It cannot start a dead network.', page: '/solar' },
      { term: 'Black start', text: 'Restarting a dead network from a source that needs no outside power.', page: '/scenarios' },
      { term: 'Synchronising', text: 'Matching voltage, frequency and phase angle before two networks are connected.', page: '/grid' },
      { term: 'Load shedding', text: 'Switching off less important consumers to save the rest.', page: '/loads' },
      { term: 'N+1', text: 'One unit more than needed, so that any single unit may fail.', page: '/diesel' },
    ],
  },
];
