import { useSyncExternalStore } from "react";

/**
 * Loads something once for everybody who needs it. Callers with the same key share one request and its answer; another
 * key (the count of changes the live channel told of, another person) loads again. A failure is not kept, so the next
 * caller asks again. Made once per kind of data, at the top of its hook's file, and read through `useAsync`.
 */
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
    /** Puts a known answer in place of the loaded one (what was just saved) */
    store: (key: Key, value: T) => replace({ key, answer: Promise.resolve(value) }),
    /** Forgets the answer, so the next read asks again: after a change of one's own, and in tests */
    refresh: () => replace(null),
    /** Goes up with every `store` and `refresh`, for a hook that has to follow them */
    useChanges: () => useSyncExternalStore(subscribe, () => changes),
  };
}
