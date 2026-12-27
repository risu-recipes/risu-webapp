import { useSyncExternalStore } from "react";

/** Callers with the same key share one request; a new key loads again. Failures are not kept. */
export function sharedRequest<Key, T>(request: () => Promise<T>) {
  let shared: { key: Key; answer: Promise<T> } | null = null;
  let changes = 0;
  const listeners = new Set<() => void>();

  const replace = (next: typeof shared) => {
    shared = next;
    changes += 1;
    listeners.forEach((listener) => listener());
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };

  return {
    load: (key: Key): Promise<T> => {
      if (shared?.key !== key) {
        const answer = request().catch((error) => {
          if (shared?.answer === answer) shared = null;
          throw error;
        });
        shared = { key, answer };
      }
      return shared.answer;
    },
    store: (key: Key, value: T) => replace({ key, answer: Promise.resolve(value) }),
    /** The next read asks again (after own changes, and in tests) */
    refresh: () => replace(null),
    useChanges: () => useSyncExternalStore(subscribe, () => changes),
  };
}
