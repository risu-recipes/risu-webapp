import { useCallback, useEffect, useState } from "react";
import { useLocation } from "react-router";
import { rememberedListCount, rememberListCount } from "../utils/rememberedListCount";
import { useEndReached } from "./useEndReached";

/** First chunk size, and how many are added near the end */
export const LIST_CHUNK = 30;

/**
 * Renders in `LIST_CHUNK` steps; put `sentinel` after the list. New `resetKey` starts over; count kept per
 * history entry so scroll restores. All rendered without IntersectionObserver.
 */
export function useProgressiveList(total: number, resetKey: string) {
  const { key: locationKey } = useLocation();
  const [state, setState] = useState(() => ({ resetKey, count: rememberedListCount(locationKey) ?? LIST_CHUNK }));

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
