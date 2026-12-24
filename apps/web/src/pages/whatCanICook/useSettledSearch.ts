import { useCallback, useEffect, useState } from "react";
import { useAsync } from "../../hooks/useAsync";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";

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
 * Runs a search that changes with every tap, for the picker's count and for the results. `key` holds everything the
 * search depends on, null while there is nothing to search for. While a changed search waits or loads the last results stay
 * (`isCurrent` is false then), so neither the count nor the list flickers; answers of an older search are dropped. A
 * failed search runs again when the device is back online.
 */
export function useSettledSearch<T>(key: string | null, load: (key: string) => Promise<T>, { isUrgent, refreshKey }: SettledSearchOptions) {
  const settled = useDebouncedValue(key, settleMs, (value) => value === null || isUrgent);
  const run = useCallback(() => (settled === null ? nothing() : load(settled)), [settled, load]);
  const { data, error, retry } = useAsync(run, refreshKey);
  const [last, setLast] = useState<T>();
  if (data !== undefined && data !== last) setLast(data);
  // The first search after an empty start has nothing older to show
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
