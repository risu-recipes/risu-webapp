import type { DateRange, PlanView } from "./utils/planRange";
import { useMemo, useState } from "react";
import { isInMonth } from "@/utils/dates/calendar";
import { shiftAnchor, viewRange } from "./utils/planRange";

/**
 * Which week or month the plan shows. `today` only seeds the start: it is the device's date, and the plan's own
 * "today" (in the account's or household's zone) can be a day off, even in another week. Until the person steps
 * through the plan or picks a day, the plan follows `planToday` once it is known.
 */
export function usePlanNavigation(today: string, planToday?: string) {
  const [view, setView] = useState<PlanView>("week");
  // null: follow today (the plan's once known); set once the person moves or picks themselves
  const [ownAnchor, setOwnAnchor] = useState<string | null>(null);
  const [ownPicked, setOwnPicked] = useState<string | null>(null);
  const followed = planToday ?? today;
  const anchor = ownAnchor ?? followed;
  const picked = ownPicked ?? followed;

  const range: DateRange = useMemo(() => viewRange(view, anchor), [view, anchor]);
  // The month view lists one day below the grid: the picked one while it is in the month, else today's or the first
  const selectedDate = isInMonth(picked, anchor) ? picked : isInMonth(followed, anchor) ? followed : anchor;

  return {
    view,
    setView,
    anchor,
    range,
    selectedDate,
    selectDate: setOwnPicked,
    previous: () => setOwnAnchor(shiftAnchor(view, anchor, -1)),
    next: () => setOwnAnchor(shiftAnchor(view, anchor, 1)),
    goToToday: (planDay: string) => {
      setOwnAnchor(planDay);
      setOwnPicked(planDay);
    },
  };
}
