import type { HaveParams } from "./haveParams";
import { useMemo } from "react";
import { useSearchParams } from "react-router";
import { haveParamsOf, haveSearchOf } from "./haveParams";

/** The foods, scope and category of "What I have" from the URL; changes replace the entry, so back leaves the view */
export function useHaveParams() {
  const [search, setSearch] = useSearchParams();
  const params = useMemo(() => haveParamsOf(search), [search]);
  const set = (patch: Partial<HaveParams>) => setSearch((previous) => haveSearchOf({ ...haveParamsOf(previous), ...patch }), { replace: true });
  return {
    ...params,
    setFoods: (foods: string[]) => set({ foods }),
    setScope: (scope: HaveParams["scope"]) => set({ scope }),
    setCategory: (category: string | null) => set({ category }),
  };
}
