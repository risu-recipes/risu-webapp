import type { DiscoverFilter } from "./discoverFilter";
import { useMemo } from "react";
import { useSearchParams } from "react-router";
import { useUrlSearchText } from "@/hooks/useUrlSearchText";
import { discoverFilterToParams, parseDiscoverFilter } from "./discoverFilter";

/** Search text reaches the URL (and request) once typing pauses, a cleared search at once; the rest right away */
export function useDiscoverFilter() {
  const [params, setParams] = useSearchParams();
  const filter = useMemo(() => parseDiscoverFilter(params), [params]);
  const { searchText, setSearchText } = useUrlSearchText(filter.search, (search) =>
    setParams((prev) => discoverFilterToParams({ ...parseDiscoverFilter(prev), search }), { replace: true }));
  const update = (patch: Partial<DiscoverFilter>) => setParams(discoverFilterToParams({ ...filter, ...patch }), { replace: true });

  return { filter, searchText, setSearchText, update };
}
