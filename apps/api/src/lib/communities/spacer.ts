/** Runs per key at once, then at most every `everyMs`; extra calls merge into one */
export function createSpacer(everyMs: number, run: (key: string) => void, now: () => number = Date.now) {
  const last = new Map<string, number>();
  const later = new Map<string, ReturnType<typeof setTimeout>>();

  function call(key: string): void {
    if (later.has(key)) {
      return;
    }
    const wait = (last.get(key) ?? -Infinity) + everyMs - now();
    if (wait > 0) {
      later.set(key, setTimeout(() => {
        later.delete(key);
        call(key);
      }, wait));
      return;
    }
    last.set(key, now());
    run(key);
  }

  return {
    call,
    /** Runs for other reasons count too */
    ran: (key: string): void => void last.set(key, now()),
    stop(): void {
      later.forEach((timer) => clearTimeout(timer));
      later.clear();
    },
  };
}
