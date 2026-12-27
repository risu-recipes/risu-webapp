import { useCallback, useEffect, useState } from "react";
import { isApiRequestError } from "../api/client";

interface AsyncResult<T> {
  load: (refreshKey: number) => Promise<T>;
  attempt: number;
  data?: T;
  error?: unknown;
}

/**
 * Ignores outdated responses; wrap `load` in useCallback if it uses props. `retry` shows loading; `reload` and a
 * changed `refreshKey` keep old data, also on failure unless 403/404.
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
        // A failed reload keeps the data (editors stay mounted) unless it is gone or unreadable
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
