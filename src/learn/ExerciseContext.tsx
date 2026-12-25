import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { findFault, repairFaults } from '@/sim/faults';
import { useSim } from '@/state/SimulationContext';
import { FAULT_POINTS, HINT_COST, faultQuestions, getFaultCase, prepareFault, type FaultCase, type FaultQuestion } from './faultCases';
import { useLearn } from './LearnContext';
import { updateProgress } from './progress';

export interface Exercise {
  /** `inv-trip` for a built-in exercise, `class-…` for one from the instructor */
  id: string;
  fault: FaultCase;
  target: string;
  title: string;
  call: string;
}

export type Phase = 'search' | 'answer' | 'result';

interface ExerciseValue {
  exercise: Exercise | null;
  phase: Phase;
  questions: FaultQuestion[];
  /** First answer to each question */
  answers: number[];
  hint: boolean;
  gaveUp: boolean;
  repaired: boolean;
  score: number;
  startedAt: number;
  /** Seconds from the call to the end of the diagnosis */
  seconds: number;
  start: (e: Exercise) => void;
  showHint: () => void;
  setPhase: (p: 'search' | 'answer') => void;
  answer: (option: number) => void;
  giveUp: () => void;
  repair: () => void;
  leave: () => void;
}

const Ctx = createContext<ExerciseValue | null>(null);
/** One simulated minute per second: calm enough to read, fast enough to see a change */
const EXERCISE_SPEED = 60;

/** Built-in exercise: the faulty part is chosen again at every start. */
export function builtIn(type: string): Exercise | null {
  const fault = getFaultCase(type);
  if (!fault) return null;
  const target = fault.targets[Math.floor(Math.random() * fault.targets.length)];
  return { id: fault.type, fault, target, title: fault.title, call: fault.call };
}

export function ExerciseProvider({ children }: { children: ReactNode }) {
  const { state, update, prepare, restore } = useSim();
  const { lesson, close: closeLesson } = useLearn();
  const navigate = useNavigate();
  const [exercise, setExercise] = useState<Exercise | null>(null);
  const [phase, setPhase] = useState<Phase>('search');
  const [answers, setAnswers] = useState<number[]>([]);
  const [hint, setHint] = useState(false);
  const [gaveUp, setGaveUp] = useState(false);
  const [startedAt, setStartedAt] = useState(0);
  const [seconds, setSeconds] = useState(0);

  const questions = useMemo(() => (exercise ? faultQuestions(exercise.fault, exercise.target) : []), [exercise]);
  const score = Math.max(0, questions.reduce((sum, q, i) => sum + (answers[i] === q.correct ? q.points : 0), 0) - (hint ? HINT_COST : 0));

  const load = useCallback(
    (e: Exercise) => prepare(e.fault.hour, prepareFault(e.fault, e.target), EXERCISE_SPEED, e.fault.settleMin),
    [prepare],
  );

  const start = useCallback(
    (e: Exercise) => {
      closeLesson();
      load(e);
      setExercise(e);
      setPhase('search');
      setAnswers([]);
      setHint(false);
      setGaveUp(false);
      setStartedAt(Date.now());
      navigate('/network');
    },
    [closeLesson, load, navigate],
  );

  // a lesson takes the plant over
  useEffect(() => {
    if (lesson) setExercise(null);
  }, [lesson]);

  // "Reset" in the top bar also removes the fault: put it back while the search goes on
  const missing = !!exercise && phase !== 'result' && !findFault(state, exercise.fault.type, exercise.target);
  useEffect(() => {
    if (missing && exercise) load(exercise);
  }, [missing, exercise, load]);

  const answer = useCallback(
    (option: number) => {
      if (!exercise || answers.length >= questions.length) return;
      const all = [...answers, option];
      setAnswers(all);
      if (all.length < questions.length) return;
      const spent = Math.round((Date.now() - startedAt) / 1000);
      const total = Math.max(0, questions.reduce((sum, q, i) => sum + (all[i] === q.correct ? q.points : 0), 0) - (hint ? HINT_COST : 0));
      setSeconds(spent);
      setPhase('result');
      updateProgress((p) => ({
        ...p,
        faults: [...p.faults, { id: exercise.id, title: exercise.title, at: new Date().toISOString(), score: total, max: FAULT_POINTS, hint, seconds: spent }],
      }));
    },
    [exercise, answers, questions, startedAt, hint],
  );

  const value = useMemo<ExerciseValue>(
    () => ({
      exercise,
      phase,
      questions,
      answers,
      hint,
      gaveUp,
      repaired: !!exercise && !findFault(state, exercise.fault.type, exercise.target),
      score,
      startedAt,
      seconds,
      start,
      showHint: () => setHint(true),
      setPhase,
      answer,
      giveUp: () => {
        setGaveUp(true);
        setPhase('result');
      },
      repair: () => update((s) => repairFaults(s)),
      leave: () => {
        setExercise(null);
        restore();
        navigate('/learn?tab=faults');
      },
    }),
    [exercise, phase, questions, answers, hint, gaveUp, state, score, startedAt, seconds, start, answer, update, restore, navigate],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useExercise(): ExerciseValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useExercise must be used inside <ExerciseProvider>');
  return v;
}
