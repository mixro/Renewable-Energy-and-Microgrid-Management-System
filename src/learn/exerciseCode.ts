import type { Exercise } from './ExerciseContext';
import { getFaultCase } from './faultCases';

const PREFIX = 'MG1-';
const KEY = 'gridtwin';

/** Scrambled so that a student cannot read the answer by accident. It is not encryption. */
const scramble = (bytes: Uint8Array) => bytes.map((b, i) => b ^ KEY.charCodeAt(i % KEY.length) ^ (i & 31));

export function encodeExercise(e: Pick<Exercise, 'target' | 'title' | 'call'> & { type: string }): string {
  const bytes = scramble(new TextEncoder().encode(JSON.stringify([e.type, e.target, e.title, e.call])));
  return PREFIX + btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

const shortId = (text: string) => {
  let h = 5381;
  for (const c of text) h = (Math.imul(h, 33) ^ c.charCodeAt(0)) >>> 0;
  return h.toString(36);
};

/** Returns null when the text is not a complete exercise code. */
export function decodeExercise(code: string): Exercise | null {
  const text = code.replace(/\s+/g, '');
  if (!text.startsWith(PREFIX)) return null;
  try {
    const raw = atob(text.slice(PREFIX.length).replace(/-/g, '+').replace(/_/g, '/'));
    const [type, target, title, call] = JSON.parse(new TextDecoder().decode(scramble(Uint8Array.from(raw, (c) => c.charCodeAt(0)))));
    const fault = getFaultCase(type);
    if (!fault?.targets.includes(target) || typeof title !== 'string' || typeof call !== 'string') return null;
    return { id: `class-${shortId(text)}`, fault, target, title, call };
  } catch {
    return null;
  }
}
