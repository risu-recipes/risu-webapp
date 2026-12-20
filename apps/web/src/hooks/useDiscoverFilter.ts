import type { DiscoverFilter } from "../utils/discover/discoverFilter";
import { useMemo } from "react";
import { useSearchParams } from "react-router";
import { discoverFilterToParams, parseDiscoverFilter } from "../utils/discover/discoverFilter";
import { useUrlSearchText } from "./useUrlSearchText";

/**
 * The Discover filter: everything but the search lives in the URL right away; the search
 * text is typed into directly and reaches the URL (and so the request) once typing pauses; a cleared search at once.
 */
export function useDiscoverFilter() {
  const [params, setParams] = useSearchParams();
  const filter = useMemo(() => parseDiscoverFilter(params), [params]);
  const { searchText, setSearchText } = useUrlSearchText(filter.search, (search) =>
    setParams((prev) => discoverFilterToParams({ ...parseDiscoverFilter(prev), search }), { replace: true }));
  const update = (patch: Partial<DiscoverFilter>) => setParams(discoverFilterToParams({ ...filter, ...patch }), { replace: true });

  return { filter, searchText, setSearchText, update };
}
