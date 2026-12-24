import type { FocusEvent, RefObject } from "react";
import { useCallback, useEffect, useRef } from "react";

/**
 * Tells when the focus has left an element (the line being typed in), to use as its `onBlur`. It waits for a press that
 * takes the focus away to end: closing the line at once would move the pressed button from under the finger. Switching
 * to another window or app does not count, the focus is back afterwards.
 */
export function useLeave(ref: RefObject<HTMLElement | null>, onLeave: () => void): (event: FocusEvent) => void {
  const latestRef = useRef(onLeave);
  const isPressingRef = useRef(false);

  useEffect(() => {
    latestRef.current = onLeave;
  });

  useEffect(() => {
    const press = () => {
      isPressingRef.current = true;
    };
    const release = () => {
      isPressingRef.current = false;
    };
    document.addEventListener("pointerdown", press, true);
    document.addEventListener("pointerup", release, true);
    document.addEventListener("pointercancel", release, true);
    return () => {
      document.removeEventListener("pointerdown", press, true);
      document.removeEventListener("pointerup", release, true);
      document.removeEventListener("pointercancel", release, true);
    };
  }, []);

  return useCallback((event: FocusEvent) => {
    // React also hears of the focus moving inside a sheet the element opened; only leaving the element itself counts
    if (!event.currentTarget.contains(event.target) || event.currentTarget.contains(event.relatedTarget)) return;
    const check = () => {
      // Gone already when something else has taken its place
      if (ref.current && !ref.current.contains(document.activeElement)) latestRef.current();
    };
    // After the click that ends the press, too: it may have opened the next line already
    const checkSoon = () => {
      document.removeEventListener("pointerup", checkSoon, true);
      document.removeEventListener("pointercancel", checkSoon, true);
      setTimeout(check, 0);
    };
    if (!isPressingRef.current) return checkSoon();
    document.addEventListener("pointerup", checkSoon, true);
    document.addEventListener("pointercancel", checkSoon, true);
  }, [ref]);
}
