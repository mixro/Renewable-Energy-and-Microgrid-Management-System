import { useEffect, useRef } from 'react';

type Tick = (dt: number) => void;

/** One shared animation loop for every moving conductor on the page. */
const ticks = new Set<Tick>();
let raf = 0;
let last = 0;

function loop(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  ticks.forEach((t) => t(dt));
  raf = ticks.size ? requestAnimationFrame(loop) : 0;
}

export const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Call `fn` with the elapsed seconds on every frame. Does nothing when the user prefers reduced motion. */
export function useTicker(fn: Tick) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (reducedMotion()) return;
    const t: Tick = (dt) => ref.current(dt);
    ticks.add(t);
    if (!raf) {
      last = performance.now();
      raf = requestAnimationFrame(loop);
    }
    return () => {
      ticks.delete(t);
    };
  }, []);
}
