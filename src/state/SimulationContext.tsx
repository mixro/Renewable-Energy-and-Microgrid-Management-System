import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createInitialState, fastForward, step, toHistoryPoint } from '@/sim/engine';
import { DAY, dayIndex, hourOfDay } from '@/sim/time';
import { generateForecast, type Forecast } from '@/sim/forecast';
import { getScenario, nextStage, setGuided, stageRemaining, startScenario, stopScenario } from '@/sim/scenarios';
import { DEFAULT_PLANT, applyPlantConfig, loadPlantConfig, savePlantConfig, type PlantConfig } from '@/sim/plant';
import { pauseMotion } from '@/components/flow/ticker';
import type { HistoryPoint, SimState } from '@/sim/types';

/** Wall-clock period of one simulation tick */
export const TICK_MS = 250;
/** Sim-seconds between stored history samples (charts) */
export const SAMPLE_S = 300;
const HISTORY_MAX = 48 * 12; // 48 h at 5-min resolution
const FAST_MAX = 240; // per-tick trace for transients (frequency, voltage)
/** Prefill so the twin opens mid-morning with a populated trend */
const PREFILL_S = 10 * 3600;

export const SPEEDS = [1, 60, 300, 900, 3600] as const;
export type Speed = (typeof SPEEDS)[number];

export interface FastPoint {
  tick: number;
  t: number;
  frequency: number;
  voltage: number;
}

interface SimContextValue {
  state: SimState;
  history: HistoryPoint[];
  fast: FastPoint[];
  running: boolean;
  speed: Speed;
  setRunning: (r: boolean) => void;
  setSpeed: (s: Speed) => void;
  reset: () => void;
  /** Apply an immediate change to the live state (controls, overrides, toggles) */
  update: (fn: (s: SimState) => SimState) => void;
  /** Run the model forward to the next occurrence of the given hour of day */
  jumpToHour: (hour: number) => void;
  /** Simulate forward to the scenario's start hour, then run its script */
  runScenario: (id: string, guided?: boolean) => void;
  /** Guided run: let the present stage play out, then start the following one */
  nextStage: () => void;
  /** Guided run: return to the moment the stage before this one started */
  previousStage: () => void;
  canGoBack: boolean;
  setGuided: (guided: boolean) => void;
  stopScenario: () => void;
  /** Day-ahead forecast issued at the last midnight (for accuracy tracking) */
  dayAhead: Forecast;
  /** Current plant sizing and a way to change it live */
  plant: PlantConfig;
  applyPlant: (c: PlantConfig) => void;
  /**
   * Restart with the standard plant at a given hour, so every student gets the same conditions.
   * With `settleMin` the plant runs on for some time after the change.
   */
  prepare: (hour: number, change: (s: SimState) => SimState, speed: Speed, settleMin?: number) => void;
  /** Leave the prepared exercise and go back to the user's own plant */
  restore: () => void;
}

const SimContext = createContext<SimContextValue | null>(null);

function boot(plant: PlantConfig, seconds = PREFILL_S) {
  const init = applyPlantConfig(createInitialState(), plant);
  const dayAhead = generateForecast(init, 48);
  const { state, points } = fastForward(init, seconds, SAMPLE_S);
  return { state, history: points, dayAhead };
}

export function SimulationProvider({ children }: { children: ReactNode }) {
  const [plant, setPlant] = useState<PlantConfig>(loadPlantConfig);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const initial = useMemo(() => boot(plant), []);
  const [state, setState] = useState<SimState>(initial.state);
  const [history, setHistory] = useState<HistoryPoint[]>(initial.history);
  const [fast, setFast] = useState<FastPoint[]>([]);
  const [running, setRunning] = useState(true);
  const [speed, setSpeed] = useState<Speed>(300);
  const [dayAhead, setDayAhead] = useState<Forecast>(initial.dayAhead);

  const stateRef = useRef(state);
  const lastSampleRef = useRef(initial.state.t);
  /** Guided run: the plant at the start of each stage so far */
  const stagesRef = useRef<SimState[]>([]);
  /** Stage whose time is over, so the clock was slowed down once */
  const heldRef = useRef(-1);

  const commit = useCallback((next: SimState, samples: HistoryPoint[]) => {
    // issue a new day-ahead forecast at every midnight crossing
    if (dayIndex(next.t) !== dayIndex(stateRef.current.t)) {
      const midnight = { ...next, t: dayIndex(next.t) * DAY };
      setDayAhead(generateForecast(midnight, 48));
    }
    stateRef.current = next;
    setState(next);
    if (samples.length) setHistory((h) => [...h, ...samples].slice(-HISTORY_MAX));
    setFast((f) =>
      [...f, { tick: next.tick, t: next.t, frequency: next.bus.frequency, voltage: next.bus.voltagePu }].slice(-FAST_MAX),
    );
  }, []);

  useEffect(() => pauseMotion(!running), [running]);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      let dt = (speed * TICK_MS) / 1000;
      const run = stateRef.current.scenario;
      if (run?.guided && heldRef.current !== run.nextStep) {
        // the stage has played out: go on in real time until the user asks for the next one
        const left = stageRemaining(stateRef.current);
        if (left <= dt) {
          dt = Math.max(left, TICK_MS / 1000);
          heldRef.current = run.nextStep;
          setSpeed(1);
        }
      }
      const next = step(stateRef.current, dt);
      const samples: HistoryPoint[] = [];
      if (next.t - lastSampleRef.current >= SAMPLE_S) {
        samples.push(toHistoryPoint(next));
        lastSampleRef.current = next.t;
      }
      commit(next, samples);
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, [running, speed, commit]);

  const update = useCallback(
    (fn: (s: SimState) => SimState) => {
      const next = fn(stateRef.current);
      if (running) {
        stateRef.current = next;
        setState(next);
      } else {
        // when paused, advance one second so derived values refresh
        commit(step(next, 1), []);
      }
    },
    [running, commit],
  );

  const load = useCallback((b: ReturnType<typeof boot>) => {
    stateRef.current = b.state;
    lastSampleRef.current = b.state.t;
    setState(b.state);
    setHistory(b.history);
    setDayAhead(b.dayAhead);
    setFast([]);
  }, []);

  const reset = useCallback(() => load(boot(plant)), [load, plant]);

  const prepare = useCallback(
    (hour: number, change: (s: SimState) => SimState, v: Speed, settleMin = 0) => {
      const b = boot(DEFAULT_PLANT, hour * 3600);
      setPlant(DEFAULT_PLANT);
      const start = step({ ...change(b.state), events: [] }, 1);
      const { state: s1, points } = fastForward(start, settleMin * 60, 60);
      const samples = points.filter((_, i) => (i + 1) % (SAMPLE_S / 60) === 0);
      load({ ...b, state: s1, history: [...b.history, ...samples].slice(-HISTORY_MAX) });
      setSpeed(v);
      setRunning(true);
    },
    [load],
  );

  const restore = useCallback(() => {
    const own = loadPlantConfig();
    setPlant(own);
    load(boot(own));
    setSpeed(300);
    setRunning(true);
  }, [load]);

  const applyPlant = useCallback(
    (c: PlantConfig) => {
      savePlantConfig(c);
      setPlant(c);
      const next = applyPlantConfig(stateRef.current, c);
      commit(next, []);
    },
    [commit],
  );

  const jumpToHour = useCallback(
    (hour: number) => {
      const s0 = stateRef.current;
      const now = hourOfDay(s0.t);
      let delta = ((hour - now + 24) % 24) * 3600;
      if (delta < 60) delta += DAY;
      const { state: s1, points } = fastForward(s0, delta, SAMPLE_S);
      lastSampleRef.current = s1.t;
      commit(s1, points);
    },
    [commit],
  );

  const runScenario = useCallback(
    (id: string, guided = false) => {
      const sc = getScenario(id);
      if (!sc) return;
      const now = hourOfDay(stateRef.current.t);
      const ahead = (sc.startHour - now + 24) % 24;
      // simulate (rather than skip) up to the start so the charts stay continuous
      if (ahead > 0.25 && ahead < 23.5) jumpToHour(sc.startHour);
      const next = startScenario(stateRef.current, id, guided);
      stagesRef.current = guided ? [next] : [];
      heldRef.current = -1;
      lastSampleRef.current = next.t;
      commit(next, [toHistoryPoint(next)]);
      setSpeed(sc.speed);
      setRunning(true);
    },
    [jumpToHour, commit],
  );

  const goNext = useCallback(() => {
    const run = stateRef.current.scenario;
    const sc = run ? getScenario(run.id) : undefined;
    if (!run?.guided || !sc) return;
    const { state: s1, points } = fastForward(stateRef.current, stageRemaining(stateRef.current), 60);
    const samples = points.filter((_, i) => (i + 1) % (SAMPLE_S / 60) === 0);
    const next = nextStage(s1);
    stagesRef.current = next.scenario ? [...stagesRef.current, next] : [];
    heldRef.current = -1;
    lastSampleRef.current = next.t;
    commit(next, samples);
    setSpeed(sc.speed);
    setRunning(true);
  }, [commit]);

  const goBack = useCallback(() => {
    const before = stagesRef.current.slice(0, -1);
    const target = before[before.length - 1];
    const sc = target?.scenario ? getScenario(target.scenario.id) : undefined;
    if (!sc || !stateRef.current.scenario?.guided) return;
    stagesRef.current = before;
    heldRef.current = -1;
    lastSampleRef.current = target.t;
    setHistory((h) => h.filter((p) => p.t <= target.t));
    commit(target, []);
    setSpeed(sc.speed);
    setRunning(true);
  }, [commit]);

  const changeGuided = useCallback(
    (guided: boolean) => {
      const next = setGuided(stateRef.current, guided);
      const sc = next.scenario ? getScenario(next.scenario.id) : undefined;
      if (next === stateRef.current || !sc) return;
      stagesRef.current = guided ? [next] : [];
      heldRef.current = -1;
      commit(next, []);
      setSpeed(sc.speed);
    },
    [commit],
  );

  const stop = useCallback(() => {
    const run = stateRef.current.scenario;
    const sc = run?.guided ? getScenario(run.id) : undefined;
    // a guided run may have left the clock in real time
    if (sc) setSpeed(sc.speed);
    stagesRef.current = [];
    commit(stopScenario(stateRef.current), []);
  }, [commit]);

  const value = useMemo(
    () => ({ state, history, fast, running, speed, setRunning, setSpeed, reset, update, jumpToHour, runScenario, stopScenario: stop, nextStage: goNext, previousStage: goBack, canGoBack: stagesRef.current.length > 1, setGuided: changeGuided, dayAhead, plant, applyPlant, prepare, restore }),
    [state, history, fast, running, speed, reset, update, jumpToHour, runScenario, stop, goNext, goBack, changeGuided, dayAhead, plant, applyPlant, prepare, restore],
  );
  return <SimContext.Provider value={value}>{children}</SimContext.Provider>;
}

export function useSim(): SimContextValue {
  const ctx = useContext(SimContext);
  if (!ctx) throw new Error('useSim must be used inside <SimulationProvider>');
  return ctx;
}
