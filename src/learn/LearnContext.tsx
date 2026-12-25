import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useSim } from '@/state/SimulationContext';
import { getLesson, pipe, type Lesson } from './lessons';
import { getProgress, updateProgress } from './progress';

const LESSON_SPEED = 60;

interface LearnValue {
  lesson: Lesson | null;
  step: number;
  /** The task of the current step has been carried out */
  solved: boolean;
  /** The last step is behind the student */
  finished: boolean;
  startLesson: (id: string, fromStart?: boolean) => void;
  go: (delta: 1 | -1) => void;
  /** Carry out the task of this step for the student */
  solve: () => void;
  leave: () => void;
  /** End the lesson without touching the plant or the page */
  close: () => void;
}

const Ctx = createContext<LearnValue | null>(null);

export function LearnProvider({ children }: { children: ReactNode }) {
  const { state, update, prepare, restore, setSpeed } = useSim();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const [active, setActive] = useState<{ id: string; step: number } | null>(null);
  const [solvedAt, setSolvedAt] = useState(-1);
  const [finished, setFinished] = useState(false);
  const lesson = active ? (getLesson(active.id) ?? null) : null;
  const step = active?.step ?? 0;
  const cur = lesson?.steps[step];
  const solved = !!cur && (!cur.check || solvedAt === step);

  // the step was entered at this tick: judge only states that came after it
  const since = useRef(0);
  useEffect(() => {
    if (!cur?.check || solvedAt === step || finished) return;
    if (state.tick > since.current && cur.check(state, { search })) setSolvedAt(step);
  }, [state, search, cur, step, solvedAt, finished]);

  const show = useCallback(
    (page: string) => {
      if (window.location.pathname !== page) navigate(page);
    },
    [navigate],
  );

  const mark = (id: string, at: number, done = false) =>
    updateProgress((p) => {
      const old = p.lessons[id];
      return { ...p, lessons: { ...p.lessons, [id]: { step: at, done: done ? new Date().toISOString() : old?.done } } };
    });

  const startLesson = useCallback(
    (id: string, fromStart = false) => {
      const l = getLesson(id);
      if (!l) return;
      const saved = getProgress().lessons[id];
      const at = fromStart || !saved ? 0 : Math.min(saved.step, l.steps.length - 1);
      // replay what the earlier steps changed, so a lesson can be resumed anywhere
      const before = l.steps.slice(0, at).flatMap((s) => [s.enter, s.solve]);
      const changes = [l.setup, ...before, l.steps[at].enter].filter((f) => f !== undefined);
      prepare(l.hour, pipe(...changes), l.steps[at].speed ?? LESSON_SPEED);
      since.current = 0;
      setSolvedAt(-1);
      setFinished(false);
      setActive({ id, step: at });
      mark(id, at);
      navigate(l.steps[at].page);
    },
    [navigate, prepare],
  );

  const go = useCallback(
    (delta: 1 | -1) => {
      if (!lesson || !cur) return;
      const next = step + delta;
      if (next < 0) return;
      // skipping a task still leaves the plant as the next step expects it
      const skipped = delta === 1 && !solved ? cur.solve : undefined;
      if (next >= lesson.steps.length) {
        mark(lesson.id, 0, true);
        setFinished(true);
        return;
      }
      const s = lesson.steps[next];
      const changes = [skipped, s.enter].filter((f) => f !== undefined);
      if (changes.length) update(pipe(...changes));
      since.current = state.tick;
      setSpeed(s.speed ?? LESSON_SPEED);
      setSolvedAt(-1);
      setActive({ id: lesson.id, step: next });
      mark(lesson.id, next);
      show(s.page);
    },
    [lesson, cur, step, solved, update, state.tick, setSpeed, show],
  );

  const solve = useCallback(() => {
    if (cur?.solve) update(cur.solve);
    else setSolvedAt(step);
  }, [cur, step, update]);

  const close = useCallback(() => {
    setActive(null);
    setFinished(false);
  }, []);

  const leave = useCallback(() => {
    close();
    restore();
    navigate('/learn');
  }, [close, restore, navigate]);

  // point at the part of the page the step talks about
  const target = finished ? undefined : cur?.target;
  useEffect(() => {
    if (!target) return;
    // charts above the target can still move it while the page loads, so look a few times
    let looks = 6;
    let lastY = window.scrollY;
    const stop = () => (looks = 0);
    let el: Element | null = null;
    const find = () => {
      const hit = document.querySelector(`main ${target}`);
      if (hit !== el || !el?.isConnected) {
        el?.removeAttribute('data-learn-target');
        el = hit;
        el?.setAttribute('data-learn-target', '');
      }
      // wait while a smooth scroll is still on its way, or it would start again and again
      const still = window.scrollY === lastY;
      lastY = window.scrollY;
      if (el && looks > 0 && still) {
        looks--;
        const r = el.getBoundingClientRect();
        const bar = document.querySelector('.lesson-bar')?.getBoundingClientRect().bottom ?? 0;
        if (r.top < bar || r.bottom > window.innerHeight - 20) {
          const room = window.innerHeight - bar;
          window.scrollTo({ top: window.scrollY + r.top - bar - Math.max(16, (room - r.height) / 2), behavior: 'smooth' });
        }
      }
    };
    find();
    const id = window.setInterval(find, 300);
    // never fight with a student who scrolls
    const input = ['wheel', 'touchmove', 'keydown', 'pointerdown'] as const;
    input.forEach((e) => window.addEventListener(e, stop, { passive: true }));
    return () => {
      input.forEach((e) => window.removeEventListener(e, stop));
      window.clearInterval(id);
      el?.removeAttribute('data-learn-target');
    };
  }, [target, step, active?.id, pathname]);

  const value = useMemo(() => ({ lesson, step, solved, finished, startLesson, go, solve, leave, close }), [lesson, step, solved, finished, startLesson, go, solve, leave, close]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLearn(): LearnValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useLearn must be used inside <LearnProvider>');
  return v;
}
