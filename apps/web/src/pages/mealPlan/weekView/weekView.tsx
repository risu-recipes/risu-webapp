import type { MealPlanEntry, MealPlanSlot } from "@risu/shared/mealPlan";
import type { FC } from "react";
import type { EntryIndex } from "../utils/planEntries";
import { useEffect, useRef } from "react";
import { DayCard } from "../dayCard/dayCard";
import { weekDays } from "../utils/planRange";

interface WeekViewProps {
  anchor: string;
  today: string;
  slots: MealPlanSlot[];
  entries: EntryIndex;
  isShared: boolean;
  onAdd: (date: string, slot: MealPlanSlot) => void;
  onOpen: (entry: MealPlanEntry) => void;
}

/** The seven days of the week as cards, one under the other; opens with today in view. */
export const WeekView: FC<WeekViewProps> = ({ anchor, today, ...rest }) => {
  const listRef = useRef<HTMLDivElement>(null);
  // Only when the view opens: later on the person scrolls themselves
  useEffect(() => {
    listRef.current?.querySelector("[data-today=\"true\"]")?.scrollIntoView({ block: "nearest" });
  }, []);
  return (
    <div ref={listRef} className="flex flex-col gap-3">
      {weekDays(anchor).map((date) => (
        <DayCard key={date} date={date} isToday={date === today} {...rest} />
      ))}
    </div>
  );
};
