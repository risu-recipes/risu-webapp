import { useCallback, useState } from "react";
import { isApiRequestError } from "../api/client";
import { getCollection } from "../api/collections";
import { useAsync } from "./useAsync";

/** One collection. A 404 is what the API answers for a collection that is gone or private to someone else */
export function useCollection(id: string) {
  const [reloads, setReloads] = useState(0);
  const load = useCallback(() => getCollection(id), [id]);
  const { data, error, isLoading, retry } = useAsync(load, reloads);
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
