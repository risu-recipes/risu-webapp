import { expect, setSystemTime } from "bun:test";

/** A file that uses this must call afterEach(restoreClock) */
export function tick(ms = 1000): void {
  setSystemTime(new Date(Date.now() + ms));
}

export function restoreClock(): void {
  setSystemTime();
}

/** Runs queued promise callbacks and 0 ms timers, for "nothing happened" checks */
export async function flush(turns = 3): Promise<void> {
  for (let turn = 0; turn < turns; turn++) {
    await new Promise<void>((resolve) => setImmediate(resolve));
  }
}

export async function waitFor(condition: () => boolean, timeoutMs = 5000): Promise<void> {
  const until = performance.now() + timeoutMs;
  while (!condition() && performance.now() < until) {
    await new Promise<void>((resolve) => setTimeout(resolve, 1));
  }
  expect(condition()).toBe(true);
}
