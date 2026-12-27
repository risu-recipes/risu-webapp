import { useCallback, useEffect, useState } from "react";
import { useAsync } from "@/hooks/useAsync";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";

/** How long tapping has to pause before the server is asked: short, as the button counts along */
const settleMs = 200;

const nothing = () => Promise.resolve(undefined);

interface SettledSearchOptions {
  /** Ask at once, without waiting for a pause (the results are on screen already) */
  isUrgent: boolean;
  /** A change loads the same search again (the staples were saved, a recipe or the household changed) */
  refreshKey: number;
}

/**
 * `key` is null when there is nothing to search. The last results stay while a new search loads (`isCurrent` is
 * false then), and answers of older searches are dropped.
 */
export function useSettledSearch<T>(key: string | null, load: (key: string) => Promise<T>, { isUrgent, refreshKey }: SettledSearchOptions) {
  const settled = useDebouncedValue(key, settleMs, (value) => value === null || isUrgent);
  const run = useCallback(() => (settled === null ? nothing() : load(settled)), [settled, load]);
  const { data, error, retry } = useAsync(run, refreshKey);
  const [last, setLast] = useState<T>();
  if (data !== undefined && data !== last) setLast(data);
  if (key === null && last !== undefined) setLast(undefined);
  const isSettled = settled === key;
  const hasFailed = isSettled && error !== undefined;
  // Nobody has to tap again once the connection is back
  useEffect(() => {
    if (!hasFailed) return;
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [hasFailed, retry]);
  return {
    results: key === null || hasFailed ? undefined : (data ?? last),
    isCurrent: isSettled && data !== undefined,
    error: hasFailed ? error : undefined,
    retry,
  };
}
