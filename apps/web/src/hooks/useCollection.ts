import { useCallback, useState } from "react";
import { isApiRequestError } from "../api/client";
import { getCollection } from "../api/collections";
import { useLive } from "../contexts/liveContext";
import { useAsync } from "./useAsync";

/**
 * One collection, kept up to date by the live channel: changes of it and of recipes (a new title or photo).
 * A 404 is what the API answers for a collection that is gone or private to someone else
 */
export function useCollection(id: string) {
  const { collections, recipes } = useLive();
  const [reloads, setReloads] = useState(0);
  const load = useCallback(() => getCollection(id), [id]);
  // Every part only grows, so the sum changes whenever one of them does
  const { data, error, isLoading, retry } = useAsync(load, reloads + collections + recipes);
  const isMissing = isApiRequestError(error) && error.status === 404;
  return {
    collection: data ?? null,
    isLoading,
    isMissing,
    isError: error !== undefined && !isMissing,
    retry,
    reload: () => setReloads((count) => count + 1),
  };
}
