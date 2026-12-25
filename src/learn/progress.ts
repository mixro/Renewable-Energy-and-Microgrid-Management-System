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

export function useProgress(): Progress {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
}
