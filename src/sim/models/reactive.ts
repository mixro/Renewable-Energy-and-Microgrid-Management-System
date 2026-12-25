/** Switched capacitor bank on the 415 V load board. */
export const CAP_BANK = { stepKvar: 25, steps: 8, targetPf: 0.98 } as const;

/** Reactive power (kvar) drawn by a load of `kw` at a lagging power factor. */
export const kvarOf = (kw: number, pf: number) => kw * Math.tan(Math.acos(Math.min(1, Math.max(0.1, pf))));

export const powerFactorOf = (kw: number, kvar: number) => {
  const s = Math.hypot(kw, kvar);
  return s > 0.5 ? Math.abs(kw) / s : 1;
};

/** Three-phase line current in ampere for a given power and line voltage. */
export const lineCurrent = (kw: number, kvar: number, kv: number) => (kv > 0 ? Math.hypot(kw, kvar) / (Math.sqrt(3) * kv) : 0);

/** Capacitor steps the automatic controller switches in to reach the target power factor. */
export function capacitorKvar(kw: number, kvar: number): number {
  const wanted = kvar - kvarOf(kw, CAP_BANK.targetPf);
  const steps = Math.min(CAP_BANK.steps, Math.max(0, Math.ceil(wanted / CAP_BANK.stepKvar - 1e-6)));
  return Math.min(steps * CAP_BANK.stepKvar, Math.max(0, kvar));
}
