export interface Spring {
  /** Higher follows faster */
  rate: number;
  /** 1 settles without overshooting, less swings past the target first */
  damping: number;
}

/** The springs are too stiff to be computed in whole frames */
const springStepMs = 4;

/** Moves `values` and `velocity` (both changed in place) on by `dtMs` toward `target` */
export function follow<Key extends string>(
  values: Record<Key, number>,
  velocity: Record<Key, number>,
  target: Record<Key, number>,
  { rate, damping }: Spring,
  dtMs: number
): void {
  const steps = Math.ceil(dtMs / springStepMs);
  const seconds = dtMs / 1000 / steps;
  for (const key of Object.keys(target) as Key[]) {
    for (let step = 0; step < steps; step++) {
      const acceleration = rate * rate * (target[key] - values[key]) - 2 * damping * rate * velocity[key];
      velocity[key] += acceleration * seconds;
      values[key] += velocity[key] * seconds;
    }
  }
}
