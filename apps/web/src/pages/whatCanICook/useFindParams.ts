import type { FindParams } from "@/utils/whatCanICook/findParams";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useNavigationType } from "react-router";
import { findParamsOf, findPath, findResultsPath, findSearchOf, maxPicks } from "@/utils/whatCanICook/findParams";

/** In the history state of results opened from the picker: "Change" can then go back to it instead of opening another */
interface FromPicker {
  fromPicker?: boolean;
}

/** What "What can I cook?" shows, from the address. Picks replace the entry, so back leaves the page; the results are an entry of their own */
export function useFindParams() {
  const { pathname, search, state } = useLocation();
  const navigate = useNavigate();
  const type = useNavigationType();
  const isResults = pathname === findResultsPath;
  const address = useMemo(() => findParamsOf(new URLSearchParams(search)), [search]);
  // Whose recipes count is one setting for the picker and its results: going back or forward between them keeps it,
  // and the entry arrived at, which was left before a change, takes it over below. For example: open the results from the
  // picker, switch them to everyone's recipes, go back: the picker's address still says "mine" and is rewritten
  const [from, setFrom] = useState(address.from);
  if (type !== "POP" && address.from !== from) setFrom(address.from);
  const params = useMemo(() => ({ ...address, from }), [address, from]);
  // Two quick taps may both come before the address of the first one is rendered
  const latestRef = useRef(params);
  useLayoutEffect(() => {
    latestRef.current = params;
  }, [params]);
  useLayoutEffect(() => {
    if (type === "POP" && address.from !== from) void navigate({ pathname, search: findSearchOf(params) }, { replace: true, state });
  }, [type, address, from, params, pathname, state, navigate]);

  const set = (patch: Partial<FindParams>) => {
    latestRef.current = { ...latestRef.current, ...patch };
    void navigate({ pathname, search: findSearchOf(latestRef.current) }, { replace: true, state });
  };
  const pickerPath = findPath + findSearchOf({ ...params, search: "" });

  return {
    params,
    isResults,
    set,
    /** Changes the picks of a tab, given the ones it has at that moment; answers false, and changes nothing, when they would be too many */
    pick: (key: "foods" | "recipes", change: (picks: string[]) => string[]): boolean => {
      const picks = change(latestRef.current[key]);
      if (picks.length > maxPicks[key]) return false;
      set({ [key]: picks });
      return true;
    },
    /** Opens the results, with `patch` for what they should show other than the picker (another scope) */
    showResults: (patch: Partial<FindParams> = {}) =>
      void navigate({ pathname: findResultsPath, search: findSearchOf({ ...latestRef.current, ...patch, search: "" }) }, { state: { fromPicker: true } satisfies FromPicker }),
    /** Back to the picks: the entry before when the results were opened from there, else in place of the results */
    change: () => void ((state as FromPicker | null)?.fromPicker ? navigate(-1) : navigate(pickerPath, { replace: true })),
    pickerPath,
  };
}
