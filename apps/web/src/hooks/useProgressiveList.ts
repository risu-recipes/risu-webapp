import { useCallback, useEffect, useState } from "react";
import { useLocation } from "react-router";
import { rememberedListCount, rememberListCount } from "../utils/rememberedListCount";
import { useEndReached } from "./useEndReached";

/** How many cards the list renders first, and how many it adds each time the end comes near */
export const LIST_CHUNK = 30;

/**
 * Renders a long, fully loaded list in chunks: the first `LIST_CHUNK` items, then `LIST_CHUNK` more each time the
 * returned `sentinel` ref (an element after the list) comes near the screen. A new `resetKey` (the filter, sort or
 * search) starts over. The count is kept per history entry in sessionStorage, so going back to the page after
 * opening an item deep in the list renders the same items again and the scroll position can be restored.
 * Without IntersectionObserver everything is rendered.
 */
export function useProgressiveList(total: number, resetKey: string) {
  const { key: locationKey } = useLocation();
  const [state, setState] = useState(() => ({ resetKey, count: rememberedListCount(locationKey) ?? LIST_CHUNK }));

  // Another filter, sort or search starts at the first chunk again
  if (state.resetKey !== resetKey) {
    setState({ resetKey, count: LIST_CHUNK });
  }
  const canObserve = typeof IntersectionObserver !== "undefined";
  const count = canObserve ? Math.min(state.count, total) : total;
  const hasMore = count < total;

  useEffect(() => {
    rememberListCount(locationKey, state.count);
  }, [locationKey, state.count]);

  const showMore = useCallback(() => setState((current) => ({ ...current, count: current.count + LIST_CHUNK })), []);
  const sentinelRef = useEndReached({ isActive: hasMore, onReached: showMore, step: count });

  return { count, hasMore, sentinelRef };
}
