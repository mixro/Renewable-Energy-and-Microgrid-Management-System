import { choices } from './shuffle';

interface QuizQuestion {
  q: string;
  right: string;
  wrong: string[];
  why: string;
}

export interface Quiz {
  id: string;
  title: string;
  about: string;
  questions: QuizQuestion[];
}

export const QUIZZES: Quiz[] = [
  {
    id: 'network',
    title: 'The power network',
    about: 'Voltage levels, transformers, breakers and reactive power',
    questions: [
      {
        q: 'Why is power sent over the ring at 11 kV and not at 415 V?',
        right: 'The same power needs less current, so the cables lose less',
        wrong: ['High voltage makes the electrons move faster', 'Consumers need 11 kV', 'It makes the frequency more stable'],
        why: 'P = √3 · V · I · cos φ. At a higher voltage the current is smaller, and cable losses grow with the square of the current.',
      },
      {
        q: 'What does a breaker do that a simple disconnector cannot?',
        right: 'It can interrupt a fault current',
        wrong: ['It changes the voltage', 'It measures the energy', 'It stores power for a short time'],
        why: 'A breaker has a chamber that puts out the arc. A disconnector is only opened when no current flows.',
      },
      {
        q: 'A 1,250 kVA transformer carries 500 kW at a power factor of 0.80. What is its loading?',
        right: '50 %',
        wrong: ['40 %', '32 %', '80 %'],
        why: '500 kW / 0.80 = 625 kVA, and 625 / 1,250 = 50 %.',
      },
      {
        q: 'What does a capacitor bank do for the network?',
        right: 'It supplies reactive power close to the consumers',
        wrong: ['It stores energy for the night', 'It supplies active power during a peak', 'It turns direct current into alternating current'],
        why: 'The reactive power no longer has to travel through the transformers and cables, so the current falls.',
      },
      {
        q: 'The sources give 800 kW and the losses are 20 kW. The battery charges with 150 kW. How much do the consumers get?',
        right: '630 kW',
        wrong: ['800 kW', '650 kW', '970 kW'],
        why: 'Power in equals power out: 800 = 20 + 150 + 630.',
      },
    ],
  },
  {
    id: 'solar',
    title: 'Solar power',
    about: 'Panels, inverters, temperature and curtailment',
    questions: [
      {
        q: 'What does an inverter do?',
        right: 'It turns direct current into alternating current',
        wrong: ['It turns alternating current into direct current', 'It raises 415 V to 11 kV', 'It stores the solar energy'],
        why: 'Panels give direct current and the network uses 50 Hz alternating current. The transformer raises the voltage afterwards.',
      },
      {
        q: 'The irradiance stays the same, but the cells get hotter. What happens to the power?',
        right: 'It falls by about 0.35 % per degree',
        wrong: ['It rises, because heat is energy', 'It stays the same', 'It falls to zero above 25 °C'],
        why: 'The voltage of a silicon cell falls with temperature. That is why cool, bright days give the best power.',
      },
      {
        q: 'An array of 300 kWp gets 600 W/m². What power do you expect without any losses?',
        right: '180 kW',
        wrong: ['300 kW', '600 kW', '50 kW'],
        why: 'The rating is valid at 1,000 W/m², so 300 × 600 / 1,000 = 180 kW.',
      },
      {
        q: 'What is curtailment?',
        right: 'Holding power back although the sun could give more',
        wrong: ['Losses caused by dust on the panels', 'The lower output in the evening', 'A fault of the inverter'],
        why: 'When nobody can use, store or buy the power, the controller lowers the set-point of the inverters.',
      },
      {
        q: 'Two arrays with clean panels have the same size and sun, but one gives 40 % less. Its inverter is at 80 °C. What is likely?',
        right: 'The inverter limits its power because its cooling is weak',
        wrong: ['The panels are too cold', 'The inverter is too large', 'The utility takes the power away'],
        why: 'Power transistors must not get too hot, so the inverter reduces its output before it gets damaged.',
      },
    ],
  },
  {
    id: 'wind',
    title: 'Wind power',
    about: 'Cube law, power curve and storms',
    questions: [
      {
        q: 'The wind falls from 10 m/s to 5 m/s. How much of the power in the wind is left?',
        right: 'One eighth',
        wrong: ['One half', 'One quarter', 'One third'],
        why: 'Power follows the cube of the speed: 0.5 × 0.5 × 0.5 = 0.125.',
      },
      {
        q: 'The rated speed is 12 m/s. What does the turbine give at 18 m/s?',
        right: 'Its rated power, because the blades pitch',
        wrong: ['More than three times its rated power', 'Nothing, because it has stopped', 'Half of its rated power'],
        why: 'Between rated and cut-out speed the blades turn a little out of the wind to hold the power constant.',
      },
      {
        q: 'Why does the turbine stop above 25 m/s?',
        right: 'To protect the blades and the tower from the forces',
        wrong: ['Because there is no energy in strong wind', 'Because the network cannot take wind power in a storm', 'To save the oil in the gearbox'],
        why: 'The forces grow with the square of the wind speed. Stopping is cheaper than building for every storm.',
      },
      {
        q: 'What is the job of the yaw drive?',
        right: 'It turns the nacelle so that the rotor faces the wind',
        wrong: ['It turns the blades around their own axis', 'It changes the speed of the generator', 'It brakes the rotor in a storm'],
        why: 'Turning the blades is called pitch. Turning the whole nacelle is called yaw.',
      },
      {
        q: 'Why is a converter between the generator and the network?',
        right: 'The rotor speed changes with the wind, but the network needs 50 Hz',
        wrong: ['The generator gives too much voltage for the cable', 'It stores energy for calm moments', 'It cools the generator'],
        why: 'The converter turns the changing frequency into direct current and then into clean 50 Hz.',
      },
    ],
  },
  {
    id: 'battery',
    title: 'Battery storage',
    about: 'Energy, power, limits and losses',
    questions: [
      {
        q: 'A battery holds 1,200 kWh and gives 300 kW. How long does a change of its charge from 95 % to 20 % take?',
        right: '3 hours',
        wrong: ['4 hours', '2 hours', '1 hour'],
        why: '75 % of 1,200 kWh is 900 kWh, and 900 / 300 = 3 hours. Losses make it a little shorter.',
      },
      {
        q: 'What is the difference between kW and kWh?',
        right: 'kW is power at this moment, kWh is energy over time',
        wrong: ['They are two names for the same thing', 'kWh is only used for diesel', 'kW is energy, kWh is power'],
        why: 'Energy = power × time. 1 kW for one hour is 1 kWh.',
      },
      {
        q: 'Why does this plant not discharge the battery below 10 %?',
        right: 'Very low charge ages the cells and can damage them',
        wrong: ['Because the price of power would rise', 'The converter needs 10 % as fuel', 'The last 10 % is direct current'],
        why: 'Lithium cells last longer when the charge stays away from both ends.',
      },
      {
        q: 'You put 1,000 kWh in, with a round-trip efficiency of 92 %. Where are the missing 80 kWh?',
        right: 'They became heat in the cells and the converter',
        wrong: ['They stay in the battery for ever', 'They went back to the utility', 'They are reactive power'],
        why: 'Every charge and discharge has losses. That is also why the container needs cooling.',
      },
      {
        q: 'What is the outage reserve for?',
        right: 'To feed the important consumers when the utility fails',
        wrong: ['To earn money at the evening peak', 'To keep the battery cool', 'To start the solar inverters in the morning'],
        why: 'The controller does not use this energy for daily trading. It waits for an emergency.',
      },
    ],
  },
  {
    id: 'island',
    title: 'Island operation',
    about: 'Grid failure, forming the voltage and synchronising',
    questions: [
      {
        q: 'What does "grid-forming" mean?',
        right: 'The unit sets the voltage and frequency that the others follow',
        wrong: ['The unit sells its power to the utility', 'The unit is connected to the 33 kV line', 'The unit builds new cables'],
        why: 'In an island one unit has to lead. Here it is the battery converter, or a genset when the battery is not available.',
      },
      {
        q: 'The frequency of an island falls. What is happening?',
        right: 'The consumers take more power than the sources give',
        wrong: ['The sources give more power than needed', 'The voltage is too high', 'The capacitor bank is too large'],
        why: 'The missing power comes out of the rotating or controlled energy of the system, so it slows down.',
      },
      {
        q: 'Why must CB-01 open when the utility line fails?',
        right: 'Otherwise the site would feed a dead line and endanger the repair crew',
        wrong: ['To save the cost of the meter', 'Because the battery can only work alone', 'To let the transformer cool down'],
        why: 'This is called anti-islanding protection. It also keeps the site from feeding the whole district.',
      },
      {
        q: 'Which values must match before the breaker to the utility may close?',
        right: 'Voltage, frequency and phase angle',
        wrong: ['Power, energy and price', 'Current, resistance and temperature', 'Only the frequency'],
        why: 'The sync-check relay compares all three. If one is wrong, a very large current flows when the breaker closes.',
      },
      {
        q: 'Why does the controller wait five minutes after the utility returns?',
        right: 'To be sure that the utility stays stable',
        wrong: ['To let the battery become empty', 'Because the breaker needs time to cool', 'Because the law of physics requires it'],
        why: 'After a repair the line often fails again. The waiting time avoids switching back and forth.',
      },
    ],
  },
  {
    id: 'diesel',
    title: 'Diesel backup and black start',
    about: 'Starting, minimum load, load shedding and restart',
    questions: [
      {
        q: 'What supplies the consumers during the 45 seconds a genset needs to start?',
        right: 'The battery',
        wrong: ['The capacitor bank', 'The utility line', 'The fuel tank'],
        why: 'The converter reacts within milliseconds. The capacitor bank gives only reactive power.',
      },
      {
        q: 'Why should a genset not run for long below about 30 % load?',
        right: 'Fuel burns badly and leaves soot in the engine',
        wrong: ['It turns too fast', 'It uses no fuel, so the fuel gets old', 'The generator gives direct current'],
        why: 'The engine stays too cold. Unburnt fuel and soot collect in the cylinders and the exhaust, which is called wet stacking.',
      },
      {
        q: 'Which consumer is disconnected first when power is short?',
        right: 'Street lighting and EV chargers',
        wrong: ['The hospital', 'The water pumps', 'The homes'],
        why: 'The controller sheds deferrable load first, then essential load. Critical load comes last.',
      },
      {
        q: 'Which is the right order for a black start?',
        right: 'Start a source, feed critical load, add more sources, add the rest',
        wrong: ['Connect all consumers, then start a source', 'Connect the utility, then find the fault', 'Close all breakers, then crank the engine'],
        why: 'One source cannot carry everything at once. Loads are added in steps that it can handle.',
      },
      {
        q: 'A genset uses 60 litres per hour and has 1,650 litres in the tank. How long does it run?',
        right: 'About 27 hours',
        wrong: ['About 16 hours', 'About 60 hours', 'About 99 hours'],
        why: '1,650 / 60 = 27.5 hours. Operators order fuel long before that.',
      },
    ],
  },
  {
    id: 'economics',
    title: 'Cost and forecast',
    about: 'Tariffs, strategies and uncertainty',
    questions: [
      {
        q: 'When does the cost-optimal strategy charge the battery from the utility?',
        right: 'At night, when a kWh is cheap',
        wrong: ['At the evening peak', 'Whenever the sun shines', 'Never'],
        why: 'Energy bought for $0.09 at night replaces energy for $0.28 in the evening.',
      },
      {
        q: 'You can sell a kWh for $0.06 or use it later instead of buying it for $0.28. What is better?',
        right: 'Store it and use it later',
        wrong: ['Sell it at once', 'Both are equal', 'Curtail it'],
        why: 'Even with 8 % losses, a stored kWh is worth about $0.26.',
      },
      {
        q: 'What does P90 mean in a solar forecast on this page?',
        right: 'The real value will stay below it in about 9 of 10 cases',
        wrong: ['The forecast is 90 % wrong', 'The plant gives 90 % of its rating', 'The real value will be above it in 9 of 10 cases'],
        why: 'The band from P10 to P90 contains about 8 of 10 results.',
      },
      {
        q: 'What does "self-sufficiency" of 80 % mean?',
        right: '80 % of the energy used came from the own site',
        wrong: ['80 % of the solar energy was sold', 'The battery is at 80 %', 'The plant ran 80 % of the day'],
        why: 'The other 20 % were bought from the utility.',
      },
      {
        q: 'One strategy costs less, the other leaves no hospital in the dark. How do you decide?',
        right: 'Look at cost and at the unserved energy together',
        wrong: ['Always take the cheapest', 'Always take the newest', 'Look only at the CO₂'],
        why: 'A blackout has a price too. For a hospital it is far higher than any saving on energy.',
      },
    ],
  },
  {
    id: 'design',
    title: 'Sizing a microgrid',
    about: 'Energy demand, storage and N+1',
    questions: [
      {
        q: 'A village uses 2,000 kWh per day. One kWp gives 4 kWh per day after losses. How much solar covers the energy?',
        right: '500 kWp',
        wrong: ['2,000 kWp', '8,000 kWp', '250 kWp'],
        why: '2,000 / 4 = 500 kWp. The energy still has to be stored for the night.',
      },
      {
        q: 'A clinic needs 50 kW for 6 hours at night. 85 % of the battery can be used. How large must it be at least?',
        right: 'About 355 kWh',
        wrong: ['300 kWh', '50 kWh', 'About 255 kWh'],
        why: '50 × 6 = 300 kWh, and 300 / 0.85 = 353 kWh.',
      },
      {
        q: 'What does N+1 mean?',
        right: 'The site still works when its largest unit fails',
        wrong: ['Every unit has twice the size', 'One more unit is ordered every year', 'All units run at the same time'],
        why: 'You need enough units for the load, plus one.',
      },
      {
        q: 'You double the solar power but not the battery. What happens on sunny days?',
        right: 'More power is curtailed or sold cheaply',
        wrong: ['The evening is covered completely', 'The gensets run longer', 'The frequency doubles'],
        why: 'The extra energy comes at noon. Without storage it cannot move to the evening.',
      },
      {
        q: 'What do you need to know first when you design a microgrid?',
        right: 'How much power the consumers need at each hour, and which are critical',
        wrong: ['The colour of the panels', 'The price of the cheapest battery', 'The name of the utility'],
        why: 'Everything else follows from the load: energy for the solar size, night load for the battery, critical load for the backup.',
      },
    ],
  },
];

/** The options come in a new order for every attempt. */
export const quizForAttempt = (quiz: Quiz, seed: string) => quiz.questions.map((q, i) => ({ ...q, ...choices(q.right, q.wrong, `${seed}-${quiz.id}-${i}`) }));

export const getQuiz = (id: string | null) => QUIZZES.find((q) => q.id === id);
