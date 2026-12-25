import { useSyncExternalStore } from 'react';

export interface LessonMark {
  /** Furthest step reached, from 0 */
  step: number;
  /** ISO date when the lesson was finished */
  done?: string;
}

export interface FaultMark {
  id: string;
  title: string;
  at: string;
  score: number;
  max: number;
  hint: boolean;
  seconds: number;
}

export interface QuizMark {
  id: string;
  at: string;
  right: number;
  of: number;
}

export interface Student {
  name: string;
  number: string;
  group: string;
}

export interface Progress {
  student: Student;
  lessons: Record<string, LessonMark>;
  faults: FaultMark[];
  quizzes: QuizMark[];
}

const KEY = 'gridtwin.learn.v1';
const empty = (): Progress => ({ student: { name: '', number: '', group: '' }, lessons: {}, faults: [], quizzes: [] });

function read(): Progress {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...empty(), ...JSON.parse(raw) };
  } catch {
    /* unreadable storage counts as a fresh start */
  }
  return empty();
}

let current = read();
const listeners = new Set<() => void>();

export function updateProgress(fn: (p: Progress) => Progress) {
  current = fn(current);
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    /* storage unavailable: marks last until the page is closed */
  }
  listeners.forEach((l) => l());
}

export const clearProgress = () => updateProgress(empty);
export const getProgress = () => current;

/** Best result for each id, so practice never lowers a mark */
function best<T extends { id: string }>(marks: T[], value: (m: T) => number): number[] {
  const top = new Map<string, number>();
  for (const m of marks) top.set(m.id, Math.max(top.get(m.id) ?? 0, value(m)));
  return [...top.values()];
}
const average = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);

export interface Summary {
  lessons: number;
  faults: number;
  /** Average of the best results, 0–100, or null when nothing was tried */
  faultMark: number | null;
  quizzes: number;
  quizMark: number | null;
}

export function summarise(p: Progress): Summary {
  const faults = best(p.faults, (f) => (f.score / f.max) * 100);
  const quizzes = best(p.quizzes, (q) => (q.right / q.of) * 100);
  return {
    lessons: Object.values(p.lessons).filter((l) => l.done).length,
    faults: faults.length,
    faultMark: average(faults),
    quizzes: quizzes.length,
    quizMark: average(quizzes),
  };
}

const FORMAT = 'gridtwin-results';

export const toResultsFile = (p: Progress) => JSON.stringify({ format: FORMAT, version: 1, saved: new Date().toISOString(), ...p }, null, 2);

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown) => (typeof v === 'string' ? v : '');
const amount = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** Reads a results file and keeps only what it understands. Returns null for any other file. */
export function parseResultsFile(content: string): Progress | null {
  try {
    const f: unknown = JSON.parse(content);
    if (!isObject(f) || f.format !== FORMAT || !isObject(f.student) || !isObject(f.lessons)) return null;
    const rows = (v: unknown) => (Array.isArray(v) ? v.filter(isObject) : []);
    return {
      student: { name: text(f.student.name), number: text(f.student.number), group: text(f.student.group) },
      lessons: Object.fromEntries(
        Object.entries(f.lessons).flatMap(([id, l]) => (isObject(l) ? [[id, { step: amount(l.step), done: text(l.done) || undefined }]] : [])),
      ),
      faults: rows(f.faults).map((m) => ({ id: text(m.id), title: text(m.title), at: text(m.at), score: amount(m.score), max: amount(m.max) || 100, hint: m.hint === true, seconds: amount(m.seconds) })),
      quizzes: rows(f.quizzes).map((m) => ({ id: text(m.id), at: text(m.at), right: amount(m.right), of: amount(m.of) || 1 })),
    };
  } catch {
    return null;
  }
}

export function useProgress(): Progress {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
}
