import { useEffect, useState } from "react";
import { useLocation } from "react-router";
import { firstOfMonth, isInMonth } from "@/utils/dates/calendar";
import { rememberedPlanMonth } from "@/utils/rememberedPlanMonth";

/** Follows `today` (only a guess until the plan loads) until the person picks; kept per history entry */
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
