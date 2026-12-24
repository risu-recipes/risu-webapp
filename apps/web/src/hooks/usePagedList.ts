import type { Page } from "@risu/shared/page";
import { toast } from "@heroui/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { i18n } from "../i18n/i18n";
import { apiErrorMessage } from "../utils/apiErrorMessage";
import { appendNew } from "../utils/appendNew";

interface Loaded<T> {
  key: string;
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  error?: unknown;
}

/**
 * A list read page by page: the first page loads when `key` changes (the key names the query, so a new
 * search starts over; answers of an older query are dropped), `loadMore` appends the next page. The one list
 * behind every "show more" button: Discover recipes and collections, the recipes of a profile.
 */
export function usePagedList<T extends { id: string }>(key: string, loadPage: (page: number, signal: AbortSignal) => Promise<Page<T>>) {
  const [state, setState] = useState<Loaded<T> | null>(null);
  const [loadingMoreKey, setLoadingMoreKey] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const loadRef = useRef(loadPage);
  loadRef.current = loadPage;
  const currentRef = useRef<{ key: string; attempt: number }>({ key, attempt });
  currentRef.current = { key, attempt };

  useEffect(() => {
    const controller = new AbortController();
    loadRef.current(1, controller.signal).then(
      ({ items, total, pageSize }) => setState({ key: `${key}#${attempt}`, items, total, page: 1, pageSize }),
      (error) => {
        if (controller.signal.aborted) return;
        console.error(error);
        setState({ key: `${key}#${attempt}`, items: [], total: 0, page: 1, pageSize: 1, error });
      }
    );
    return () => controller.abort();
  }, [key, attempt]);

  const currentKey = `${key}#${attempt}`;
  const isCurrent = state?.key === currentKey;
  const items = isCurrent ? state.items : [];
  const total = isCurrent ? state.total : 0;
  // Tied to the query, so a new search does not inherit the pending state of the old one
  const isLoadingMore = loadingMoreKey === currentKey;

  const loadMore = useCallback(async () => {
    if (!state || state.key !== `${currentRef.current.key}#${currentRef.current.attempt}` || loadingMoreKey === state.key) return;
    setLoadingMoreKey(state.key);
    try {
      const next = await loadRef.current(state.page + 1, new AbortController().signal);
      setState((latest) =>
        latest?.key === state.key ? { ...latest, items: appendNew(latest.items, next.items), page: state.page + 1, total: next.total, pageSize: next.pageSize } : latest
      );
    } catch (error) {
      console.error(error);
      toast.danger(apiErrorMessage(error, i18n.t("common:loadMoreFailed")));
    } finally {
      setLoadingMoreKey((pending) => (pending === state.key ? null : pending));
    }
  }, [state, loadingMoreKey]);

  return {
    items,
    total,
    isLoading: !isCurrent,
    isError: isCurrent && state.error !== undefined,
    /** Why the first page failed */
    error: isCurrent ? state.error : undefined,
    // Counted in pages, not items: dropped duplicates would otherwise keep "load more" forever
    hasMore: isCurrent && state.error === undefined && state.page * state.pageSize < total,
    isLoadingMore,
    loadMore,
    retry: () => setAttempt((count) => count + 1),
  };
}
