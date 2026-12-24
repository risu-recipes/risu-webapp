import { useCallback, useLayoutEffect, useReducer, useRef } from "react";

/**
 * Moves the focus once the change just made is on the page: call the returned function together with the change, and
 * `focus` runs in the same key press or tap, so the phone keyboard opens or stays open.
 */
export function useFocusAfter(focus: () => void): () => void {
  const isWantedRef = useRef(false);
  const [, request] = useReducer((count: number) => count + 1, 0);
  useLayoutEffect(() => {
    if (!isWantedRef.current) return;
    isWantedRef.current = false;
    focus();
  });
  return useCallback(() => {
    isWantedRef.current = true;
    request();
  }, []);
}
