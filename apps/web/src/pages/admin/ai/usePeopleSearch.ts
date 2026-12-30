import { useCallback, useState } from "react";
import { listUsers } from "@/api/admin";
import { useAsync } from "@/hooks/useAsync";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";

const PAGE_SIZE = 50;

export function usePeopleSearch() {
  const [search, setSearch] = useState("");
  const query = useDebouncedValue(search.trim());
  const load = useCallback(() => listUsers({ q: query || undefined, page: 1, pageSize: PAGE_SIZE }), [query]);
  const { data, error, retry } = useAsync(load);
  return {
    search,
    setSearch,
    found: data?.items.map(({ id, displayName, name }) => ({ id, name: displayName ?? name })),
    hasMore: data !== undefined && data.total > data.items.length,
    error,
    retry,
  };
}
