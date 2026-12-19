import { useEffect, useState } from "react";
import { useLocation } from "react-router";

/** How many cards the list renders first, and how many it adds each time the end comes near */
export const LIST_CHUNK = 30;

/** Start loading the next chunk this far before the end of the list reaches the screen */
const LOAD_AHEAD = "800px 0px";

const STORAGE_KEY = "risu.listCount";
const MAX_REMEMBERED = 30;

type Remembered = Record<string, number>;

function readRemembered(): Remembered {
  try {
    return JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "{}") as Remembered;
  } catch {
    return {};
  }
}

function remember(locationKey: string, count: number) {
  try {
    const entries = Object.entries({ ...readRemembered(), [locationKey]: count });
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(entries.slice(-MAX_REMEMBERED))));
  } catch {
    // Without storage the list starts at the first chunk again, which is fine
  }
}

/**
 * Renders a long, fully loaded list in chunks: the first `LIST_CHUNK` items, then `LIST_CHUNK` more each time the
 * returned `sentinel` ref (an element after the list) comes near the screen. A new `resetKey` (the filter, sort or
 * search) starts over. The count is kept per history entry in sessionStorage, so going back to the page after
 * opening an item deep in the list renders the same items again and the scroll position can be restored.
 * Without IntersectionObserver everything is rendered.
 */
export function useProgressiveList(total: number, resetKey: string) {
  const { key: locationKey } = useLocation();
  const [state, setState] = useState(() => ({ resetKey, count: readRemembered()[locationKey] ?? LIST_CHUNK }));
  const [sentinel, setSentinel] = useState<Element | null>(null);

  // Another filter, sort or search starts at the first chunk again
  if (state.resetKey !== resetKey) {
    setState({ resetKey, count: LIST_CHUNK });
  }
  const canObserve = typeof IntersectionObserver !== "undefined";
  const count = canObserve ? Math.min(state.count, total) : total;
  const hasMore = count < total;

  useEffect(() => {
    remember(locationKey, state.count);
  }, [locationKey, state.count]);

  // A new observer reports the current state at once, so a chunk that still leaves the end on screen asks for the next one
  useEffect(() => {
    if (!canObserve || !sentinel || !hasMore) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setState((current) => ({ ...current, count: current.count + LIST_CHUNK }));
        }
      },
      { rootMargin: LOAD_AHEAD }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [canObserve, sentinel, hasMore, count]);

  return { count, hasMore, sentinelRef: setSentinel };
}
