import type { DateRange, PlanView } from "./utils/planRange";
import { useMemo, useState } from "react";
import { isInMonth, shiftAnchor, viewRange } from "./utils/planRange";

/**
 * Which week or month the plan shows. `today` only seeds the start (the device's date; the plan's own
 * "today" can differ by zone and is passed to `goToToday` and the selection once it is known).
 */
export function usePlanNavigation(today: string) {
  const [view, setView] = useState<PlanView>("week");
  const [anchor, setAnchor] = useState(today);
  const [picked, setPicked] = useState(today);

  const range: DateRange = useMemo(() => viewRange(view, anchor), [view, anchor]);
  // The month view lists one day below the grid: the picked one while it is in the month, else today's or the first
  const selectedDate = isInMonth(picked, anchor) ? picked : isInMonth(today, anchor) ? today : anchor;

  return {
    view,
    setView,
    anchor,
    range,
    selectedDate,
    selectDate: setPicked,
    previous: () => setAnchor((current) => shiftAnchor(view, current, -1)),
    next: () => setAnchor((current) => shiftAnchor(view, current, 1)),
    goToToday: (planToday: string) => {
      setAnchor(planToday);
      setPicked(planToday);
    },
  };
}
