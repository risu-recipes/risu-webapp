import type { Page } from "@risu/shared/page";
import { toast } from "@heroui/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router";
import { i18n } from "../i18n/i18n";
import { apiErrorMessage } from "../utils/apiErrorMessage";
import { appendNew } from "../utils/appendNew";
import { rememberedListCount, rememberListCount } from "../utils/rememberedListCount";

interface Loaded<T> {
  key: string;
  items: T[];
  total: number;
  /** How many pages of `pageSize` are in `items` */
  page: number;
  error?: unknown;
}

/** `pageSize` items come with every "show more"; the route gives at most `maxPageSize` in one answer */
interface PageSizes {
  pageSize: number;
  maxPageSize: number;
}

type LoadPage<T> = (page: number, pageSize: number, signal: AbortSignal) => Promise<Page<T>>;

/** The first `pages` pages, in one request when the route gives that many items at once; what is over follows page by page */
async function loadFirstPages<T extends { id: string }>(load: LoadPage<T>, pages: number, { pageSize, maxPageSize }: PageSizes, signal: AbortSignal) {
  const atOnce = Math.max(1, Math.min(pages, Math.floor(maxPageSize / pageSize)));
  let { items, total } = await load(1, atOnce * pageSize, signal);
  let page = atOnce;
  while (page < pages && page * pageSize < total) {
    const next = await load(page + 1, pageSize, signal);
    items = appendNew(items, next.items);
    total = next.total;
    page += 1;
  }
  return { items, total, page };
}

/**
 * A list read page by page: the first page loads when `key` changes (the key names the query, so a new
 * search starts over; answers of an older query are dropped), `loadMore` appends the next page. The one list
 * behind every "show more" button: Discover recipes and collections, the recipes of a profile.
 * How far it was read is kept per history entry (like `useProgressiveList` does), so going back to the page after opening
 * an item far down loads as many pages again, and the scroll position can be restored.
 */
export function usePagedList<T extends { id: string }>(key: string, { pageSize, maxPageSize }: PageSizes, loadPage: LoadPage<T>) {
  const { key: locationKey } = useLocation();
  const [state, setState] = useState<Loaded<T> | null>(null);
  const [loadingMoreKey, setLoadingMoreKey] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const loadRef = useRef(loadPage);
  loadRef.current = loadPage;
  const currentRef = useRef<{ key: string; attempt: number }>({ key, attempt });
  currentRef.current = { key, attempt };
  // With the query: a history entry made by loading the app has the same key as any other such entry
  const entryKey = `${locationKey}:${key}`;
  const entryKeyRef = useRef(entryKey);
  entryKeyRef.current = entryKey;

  useEffect(() => {
    const controller = new AbortController();
    const pages = Math.ceil((rememberedListCount(entryKeyRef.current) ?? pageSize) / pageSize);
    loadFirstPages(loadRef.current, pages, { pageSize, maxPageSize }, controller.signal).then(
      (loaded) => setState({ key: `${key}#${attempt}`, ...loaded }),
      (error) => {
        if (controller.signal.aborted) return;
        console.error(error);
        setState({ key: `${key}#${attempt}`, items: [], total: 0, page: 1, error });
      }
    );
    return () => controller.abort();
  }, [key, attempt, pageSize, maxPageSize]);

  const currentKey = `${key}#${attempt}`;
  const isCurrent = state?.key === currentKey;
  const loadedPages = isCurrent && state.error === undefined ? state.page : 0;

  // Only what "show more" added: the first page is what a list starts with anyway
  useEffect(() => {
    if (loadedPages > 1) rememberListCount(entryKey, loadedPages * pageSize);
  }, [entryKey, loadedPages, pageSize]);

  const items = isCurrent ? state.items : [];
  const total = isCurrent ? state.total : 0;
  // Tied to the query, so a new search does not inherit the pending state of the old one
  const isLoadingMore = loadingMoreKey === currentKey;

  const loadMore = useCallback(async () => {
    if (!state || state.key !== `${currentRef.current.key}#${currentRef.current.attempt}` || loadingMoreKey === state.key) return;
    setLoadingMoreKey(state.key);
    try {
      const next = await loadRef.current(state.page + 1, pageSize, new AbortController().signal);
      setState((latest) =>
        latest?.key === state.key ? { ...latest, items: appendNew(latest.items, next.items), page: state.page + 1, total: next.total } : latest
      );
    } catch (error) {
      console.error(error);
      toast.danger(apiErrorMessage(error, i18n.t("common:loadMoreFailed")));
    } finally {
      setLoadingMoreKey((pending) => (pending === state.key ? null : pending));
    }
  }, [state, loadingMoreKey, pageSize]);

  return {
    items,
    total,
    isLoading: !isCurrent,
    isError: isCurrent && state.error !== undefined,
    /** Why the first page failed */
    error: isCurrent ? state.error : undefined,
    // Counted in pages, not items: dropped duplicates would otherwise keep "load more" forever
    hasMore: loadedPages > 0 && loadedPages * pageSize < total,
    isLoadingMore,
    loadMore,
    retry: () => setAttempt((count) => count + 1),
  };
}
