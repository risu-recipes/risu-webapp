import { useCallback } from "react";
import { isApiRequestError } from "@/api/client";
import { getCollection } from "@/api/collections";
import { useLive } from "@/contexts/liveContext";
import { useAsync } from "@/hooks/useAsync";

/** Updated live; a 404 means gone or private to someone else */
export function useCollection(id: string) {
  const { collections, recipes } = useLive();
  const load = useCallback(() => getCollection(id), [id]);
  // Every part only grows, so the sum changes whenever one of them does
  const { data, error, isLoading, retry, reload } = useAsync(load, collections + recipes);
  const isMissing = isApiRequestError(error) && error.status === 404;
  return {
    collection: data ?? null,
    isLoading,
    isMissing,
    isError: error !== undefined && !isMissing,
    retry,
    reload,
  };
}
