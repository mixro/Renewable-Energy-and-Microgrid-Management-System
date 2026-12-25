import { useEffect, useRef } from 'react';
import { onMotionPause } from './ticker';

/**
 * Endless movement that the browser plays on its own, so it stays smooth while
 * the page is busy with calculations or charts. `rate` changes the speed on the
 * fly: the movement continues from where it is, without a jump or a restart.
 */
export function usePlayback<T extends Element>(keyframes: Keyframe[], seconds: number, rate: number, startAt = 0) {
  const ref = useRef<T>(null);
  const target = useRef(rate);
  const wakeRef = useRef<() => void>(undefined);
  const start = useRef({ keyframes, seconds, startAt });
  target.current = rate;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const s = start.current;
    const a = el.animate(s.keyframes, { duration: s.seconds * 1000, iterations: Infinity });
    a.currentTime = s.startAt * s.seconds * 1000;
    let speed = target.current;
    let timer = 0;
    let held = false;
    a.playbackRate = speed;
    // heavy parts speed up and slow down over a second or two
    const ease = () => {
      const left = target.current - speed;
      const near = Math.abs(left) <= 0.02 * Math.max(0.2, Math.abs(target.current));
      speed = near ? target.current : speed + left * 0.2;
      a.updatePlaybackRate(speed);
      if (!near) return;
      window.clearInterval(timer);
      timer = 0;
    };
    const wake = () => {
      if (!held && !timer && target.current !== speed) timer = window.setInterval(ease, 120);
    };
    wakeRef.current = wake;
    const off = onMotionPause((p) => {
      held = p;
      if (p) {
        window.clearInterval(timer);
        timer = 0;
        a.pause();
      } else {
        a.play();
        wake();
      }
    });
    return () => {
      off();
      window.clearInterval(timer);
      a.cancel();
    };
  }, []);

  useEffect(() => wakeRef.current?.(), [rate]);
  return ref;
}
