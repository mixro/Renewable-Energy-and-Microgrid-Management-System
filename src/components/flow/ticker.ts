import { useEffect, useRef, type RefObject } from 'react';

type Tick = (dt: number) => void;

/*
 * One shared clock for everything that moves because the plant runs: power
 * marks, waves, rotors, clouds. These movements carry information, so they run
 * for everybody and stand still with the plant's own pause button. Decoration,
 * such as cards sliding in, follows the reduced-motion setting of the device.
 */
const ticks = new Set<Tick>();
let raf = 0;
let last = 0;
let paused = false;

function loop(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  ticks.forEach((t) => t(dt));
  raf = ticks.size && !paused ? requestAnimationFrame(loop) : 0;
}

function wake() {
  if (raf || paused || !ticks.size) return;
  last = performance.now();
  raf = requestAnimationFrame(loop);
}

/** Movements that the browser plays by itself, without the shared clock */
const players = new Set<(paused: boolean) => void>();

/** Stop or continue all plant movements. */
export function pauseMotion(p: boolean) {
  if (p === paused) return;
  paused = p;
  document.documentElement.classList.toggle('motion-paused', p);
  players.forEach((f) => f(p));
  wake();
}

export function onMotionPause(f: (paused: boolean) => void) {
  players.add(f);
  f(paused);
  return () => {
    players.delete(f);
  };
}

/** Elements outside the screen, whose movement can be skipped */
const hidden = new WeakSet<Element>();
const watcher =
  typeof IntersectionObserver === 'undefined'
    ? null
    : new IntersectionObserver((entries) => entries.forEach((e) => (e.isIntersecting ? hidden.delete(e.target) : hidden.add(e.target))), { rootMargin: '80px' });

/** Call `fn` with the elapsed seconds on every frame, while the picture around `at` is on the screen. */
export function useTicker(fn: Tick, at: RefObject<SVGElement | null>) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    let svg: Element | null = null;
    const t: Tick = (dt) => {
      const now = at.current?.ownerSVGElement ?? null;
      if (now !== svg) {
        svg = now;
        if (svg) watcher?.observe(svg);
      }
      if (!svg || !hidden.has(svg)) ref.current(dt);
    };
    ticks.add(t);
    wake();
    return () => {
      ticks.delete(t);
    };
  }, [at]);
}
