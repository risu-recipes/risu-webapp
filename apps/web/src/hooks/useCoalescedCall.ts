import { useCallback, useEffect, useRef } from "react";

/**
 * Makes one call out of many: `call` runs once no more were asked for during `quietMs`, and at the latest `maxWaitMs`
 * after the first one. Unmounting drops a call that is still waiting.
 */
export function useCoalescedCall(call: () => void, { quietMs = 500, maxWaitMs = 5000 } = {}): () => void {
  const callRef = useRef(call);
  useEffect(() => {
    callRef.current = call;
  });
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const dueAtRef = useRef<number | null>(null);
  useEffect(() => () => clearTimeout(timerRef.current), []);

  return useCallback(() => {
    const now = Date.now();
    dueAtRef.current ??= now + maxWaitMs;
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      dueAtRef.current = null;
      callRef.current();
    }, Math.max(0, Math.min(quietMs, dueAtRef.current - now)));
  }, [quietMs, maxWaitMs]);
}
