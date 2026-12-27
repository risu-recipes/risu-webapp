import { useCallback, useEffect, useRef } from "react";

/** `call` runs after `quietMs` of quiet, at latest `maxWaitMs` after the first; unmount drops it */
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
