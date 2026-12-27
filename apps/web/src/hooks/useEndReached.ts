import { useEffect, useState } from "react";

/** Start before the end of the list reaches the screen, so the next items are mostly there in time */
const LOAD_AHEAD = "800px 0px";

interface EndReachedOptions {
  /** Whether there is more to show, and nothing on its way */
  isActive: boolean;
  /** Keep its identity (`useCallback`) */
  onReached: () => void;
  /** Looks again when it changes, so a step that still leaves the end on screen asks for the next one */
  step: number;
}

/** Calls `onReached` when the element with the returned ref (put it after the list) comes near the screen. */
export function useEndReached({ isActive, onReached, step }: EndReachedOptions) {
  const [end, setEnd] = useState<Element | null>(null);

  // A new observer reports the current state at once
  useEffect(() => {
    if (!isActive || !end || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => entries.some((entry) => entry.isIntersecting) && onReached(), { rootMargin: LOAD_AHEAD });
    observer.observe(end);
    return () => observer.disconnect();
  }, [isActive, end, onReached, step]);

  return setEnd;
}
