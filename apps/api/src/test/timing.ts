import { expect, setSystemTime } from "bun:test";

/** Moves the clock forward by `ms` at once, instead of sleeping to get a later timestamp. A file that uses it calls `afterEach(restoreClock)`. */
export function tick(ms = 1000): void {
  setSystemTime(new Date(Date.now() + ms));
}

export function restoreClock(): void {
  setSystemTime();
}

/** Lets everything that is queued (promise callbacks, timers of 0 ms) run; for "nothing happened" checks */
export async function flush(turns = 3): Promise<void> {
  for (let turn = 0; turn < turns; turn++) {
    await new Promise<void>((resolve) => setImmediate(resolve));
  }
}

/** Waits for something that happens in the background; fails when it does not within the time */
export async function waitFor(condition: () => boolean, timeoutMs = 5000): Promise<void> {
  const until = performance.now() + timeoutMs;
  while (!condition() && performance.now() < until) {
    await new Promise<void>((resolve) => setTimeout(resolve, 1));
  }
  expect(condition()).toBe(true);
}
