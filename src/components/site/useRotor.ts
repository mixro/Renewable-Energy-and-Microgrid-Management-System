import { useState } from 'react';
import { usePlayback } from '@/components/flow/usePlayback';

const TURN: Keyframe[] = [{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }];
/** Speed at which the movement plays at rate 1 */
const BASE_RPM = 10;

/** Rotor that turns at the live rpm around the origin of its own group. */
export function useRotor<T extends Element>(rpm: number) {
  const [startAt] = useState(Math.random);
  return usePlayback<T>(TURN, 60 / BASE_RPM, rpm / BASE_RPM, startAt);
}
