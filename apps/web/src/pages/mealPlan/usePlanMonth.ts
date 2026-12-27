import { useEffect, useState } from "react";
import { useLocation } from "react-router";
import { firstOfMonth, isInMonth } from "@/utils/dates/calendar";
import { rememberedPlanMonth } from "@/utils/rememberedPlanMonth";

/**
 * Which month the calendar shows (as a date in it) and which day is picked. Until the person turns the page or picks a
 * day it follows `today`, which can still move: the device's date is only a guess until the plan is loaded.
 * Both are kept per history entry, for the way back from a recipe.
 */
export function usePlanMonth(today: string) {
  const { key } = useLocation();
  const [ownShown, setOwnShown] = useState(() => rememberedPlanMonth.read(key)?.shown);
  const [picked, setPicked] = useState(() => rememberedPlanMonth.read(key)?.picked);

  useEffect(() => {
    if (ownShown || picked) rememberedPlanMonth.remember(key, { shown: ownShown, picked });
  }, [key, ownShown, picked]);

  const shown = ownShown ?? today;
  // The day below the calendar is always one of the month: the picked one, else today, else the first
  const selectedDate = [picked, today].find((date) => date !== undefined && isInMonth(date, shown)) ?? firstOfMonth(shown);
  return { shown, showMonthOf: setOwnShown, selectedDate, pick: setPicked };
}
