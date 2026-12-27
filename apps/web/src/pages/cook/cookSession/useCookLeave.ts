import { useEffect, useRef, useState } from "react";
import { useBlocker } from "react-router";

/** Leaving stops the timers, so while any runs every way out asks first: close, Escape, back gesture, "Cooked it" */
export function useCookLeave(activeCount: number, stopTimers: () => void) {
  const allowedRef = useRef(false);
  const [pending, setPending] = useState<(() => void) | null>(null);
  const blocker = useBlocker(({ currentLocation, nextLocation }) => activeCount > 0 && !allowedRef.current && currentLocation.pathname !== nextLocation.pathname);

  // Staying after all (logging "cooked it" failed) and starting a new timer asks again
  useEffect(() => {
    if (activeCount > 0) allowedRef.current = false;
  }, [activeCount]);

  return {
    isAsking: blocker.state === "blocked" || pending !== null,
    /** `action` calls `release` itself once sure to leave, so timers stay when it fails */
    guard: (action: () => void) => {
      if (activeCount > 0) setPending(() => action);
      else action();
    },
    /** Stops the timers and lets the next navigation out of cooking mode through */
    release: () => {
      stopTimers();
      allowedRef.current = true;
    },
    stay: () => {
      blocker.reset?.();
      setPending(null);
    },
    leave: () => {
      setPending(null);
      if (blocker.state === "blocked") {
        stopTimers();
        allowedRef.current = true;
        blocker.proceed?.();
      }
      pending?.();
    },
  };
}
