import { AsyncLocalStorage } from "node:async_hooks";

const scope = new AsyncLocalStorage<true>();

/** Runs `fn` as the instance setup, the only place allowed to sign up the very first account */
export function runInSetupScope<T>(fn: () => Promise<T>): Promise<T> {
  return scope.run(true, fn);
}

export function inSetupScope(): boolean {
  return scope.getStore() === true;
}
