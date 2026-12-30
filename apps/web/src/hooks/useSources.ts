import type { RecipeSource } from "@risu/shared/source";
import { useCallback } from "react";
import { listSources } from "@/api/sources";
import { useAuth } from "@/contexts/authContext";
import { useAsync } from "./useAsync";

const none: RecipeSource[] = [];

/** Empty for visitors, while loading and on failure */
export function useSources(): RecipeSource[] {
  const isAsked = useAuth().user !== null;
  const load = useCallback(() => (isAsked ? listSources() : Promise.resolve(none)), [isAsked]);
  return useAsync(load).data ?? none;
}
