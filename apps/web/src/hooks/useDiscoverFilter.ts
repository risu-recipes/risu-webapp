import type { DiscoverFilter } from "../utils/discover/discoverFilter";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { discoverFilterToParams, parseDiscoverFilter } from "../utils/discover/discoverFilter";
import { useDebouncedValue } from "./useDebouncedValue";

const isBlank = (text: string) => text.trim() === "";

/**
 * The Discover filter: everything but the search lives in the URL right away; the search
 * text is typed into directly and reaches the URL (and so the request) once typing pauses; a cleared search at once.
 */
export function useDiscoverFilter() {
  const [params, setParams] = useSearchParams();
  const fromUrl = useMemo(() => parseDiscoverFilter(params), [params]);
  const [searchText, setSearchText] = useState(fromUrl.search);
  const settled = useDebouncedValue(searchText, undefined, isBlank);

  // Back/forward replaces the text; otherwise the URL follows the settled text
  const [urlSearch, setUrlSearch] = useState(fromUrl.search);
  if (urlSearch !== fromUrl.search) {
    setUrlSearch(fromUrl.search);
    if (fromUrl.search !== settled) setSearchText(fromUrl.search);
  }

  useEffect(() => {
    if (settled === fromUrl.search) return;
    setParams((prev) => discoverFilterToParams({ ...parseDiscoverFilter(prev), search: settled }), { replace: true });
  }, [settled, fromUrl.search, setParams]);

  const filter: DiscoverFilter = { ...fromUrl, search: settled };
  const update = (patch: Partial<DiscoverFilter>) => setParams(discoverFilterToParams({ ...filter, ...patch }), { replace: true });

  return { filter, searchText, setSearchText, update };
}
