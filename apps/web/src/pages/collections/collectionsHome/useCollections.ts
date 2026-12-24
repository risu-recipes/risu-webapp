import { useCallback } from "react";
import { listCollections } from "@/api/collections";
import { useLive } from "@/contexts/liveContext";
import { useAsync } from "@/hooks/useAsync";

/** The viewer's own and saved collections, kept up to date live; `reload` fetches again but keeps the list until the answer comes */
export function useCollections() {
  const { collections } = useLive();
  const load = useCallback(() => listCollections(), []);
  const { data, error, isLoading, retry, reload } = useAsync(load, collections);
  return { items: data ?? [], isLoading, isError: error !== undefined, retry, reload };
}
