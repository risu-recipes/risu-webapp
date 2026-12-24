import { useCallback, useEffect, useState } from "react";
import { isApiRequestError } from "../api/client";

interface AsyncResult<T> {
  load: (refreshKey: number) => Promise<T>;
  attempt: number;
  data?: T;
  error?: unknown;
}

/**
 * Runs `load` on mount and whenever its identity changes (wrap it in
 * useCallback when it depends on props). Responses of outdated calls are ignored.
 * There are three ways to load again:
 * - `retry`: after an error; it shows the loading state.
 * - `reload`: after a change of the data; it keeps the data on screen until the new one arrives, and also when that load
 *   fails, unless the API answered 403 or 404.
 * - a changed `refreshKey` (passed to `load`), for changes announced by the live channel; it does the same as `reload`.
 */
export function useAsync<T>(load: (refreshKey: number) => Promise<T>, refreshKey = 0) {
  const [attempt, setAttempt] = useState(0);
  const [reloads, setReloads] = useState(0);
  const [result, setResult] = useState<AsyncResult<T> | null>(null);

  useEffect(() => {
    let isStale = false;
    load(refreshKey).then(
      (data) => {
        if (!isStale) setResult({ load, attempt, data });
      },
      (error) => {
        if (isStale) return;
        console.error(error);
        // A failed reload keeps the data on screen (an open editor stays mounted),
        // unless the answer says it is gone or no longer readable
        const gone = isApiRequestError(error) && (error.status === 403 || error.status === 404);
        setResult((previous) => (!gone && previous?.load === load && previous.attempt === attempt && previous.data !== undefined ? previous : { load, attempt, error }));
      }
    );
    return () => {
      isStale = true;
    };
  }, [load, attempt, refreshKey, reloads]);

  const retry = useCallback(() => setAttempt((count) => count + 1), []);
  const reload = useCallback(() => setReloads((count) => count + 1), []);
  const isLoading = result?.load !== load || result.attempt !== attempt;
  return {
    data: isLoading ? undefined : result?.data,
    error: isLoading ? undefined : result?.error,
    isLoading,
    retry,
    reload,
  };
}
