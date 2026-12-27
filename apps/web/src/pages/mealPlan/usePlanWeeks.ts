import { useCallback, useEffect, useState } from "react";
import { useLocation } from "react-router";
import { rememberedListCount, rememberListCount } from "@/utils/rememberedListCount";

/** How many weeks the list of days starts with (the running one counts), and how many it adds near its end */
const WEEKS_STEP = 2;

/**
 * How many weeks the list of days goes. Kept per history entry, so going back to the plan after opening a recipe far
 * down shows the same days again and the scroll position can be restored.
 */
export function usePlanWeeks() {
  // A key of its own: the recipe list counts its cards the same way, and an entry made by loading the app has the same key on both pages
  const key = `${useLocation().key}:plan`;
  const [weeks, setWeeks] = useState(() => rememberedListCount(key) ?? WEEKS_STEP);

  useEffect(() => {
    rememberListCount(key, weeks);
  }, [key, weeks]);

  const showMore = useCallback(() => setWeeks((current) => current + WEEKS_STEP), []);
  return { weeks, showMore };
}
