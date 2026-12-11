import { useEffect, useRef } from 'react';

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Smooth rotor rotation driven by requestAnimationFrame.
 *
 * The angle is integrated from the *current* rpm every frame, so speed
 * changes from the simulation never restart or jump the animation (which is
 * what happens when a CSS/SMIL duration is changed on every tick). The
 * caller decides how to apply the angle, so the pivot is always exact.
 */
export function useRotor<T extends Element>(rpm: number, apply: (el: T, deg: number) => void, visualScale = 1) {
  const ref = useRef<T>(null);
  const rpmRef = useRef(rpm);
  const applyRef = useRef(apply);
  rpmRef.current = rpm;
  applyRef.current = apply;

  useEffect(() => {
    if (reducedMotion()) return;
    let angle = Math.random() * 120;
    let last = performance.now();
    let speed = 0; // deg/s, eased so start-up and parking look mechanical
    let raf = 0;
    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const target = rpmRef.current * 6 * visualScale; // rpm → deg/s
      speed += (target - speed) * Math.min(1, dt * 1.5);
      angle = (angle + speed * dt) % 360;
      if (ref.current) applyRef.current(ref.current, angle);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [visualScale]);

  return ref;
}
