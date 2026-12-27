import type { FocusEvent, RefObject } from "react";
import { useCallback, useEffect, useRef } from "react";

/**
 * Use as `onBlur` to hear when the focus has left the element. It waits for the press to end, else the pressed
 * button would move from under the finger. Switching windows does not count.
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
    // React also reports focus moves inside a sheet the element opened; only leaving the element itself counts
    if (!event.currentTarget.contains(event.target) || event.currentTarget.contains(event.relatedTarget)) return;
    const check = () => {
      // Gone when something else took its place
      if (ref.current && !ref.current.contains(document.activeElement)) latestRef.current();
    };
    // Also after the click that ends the press: it may have opened the next line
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
