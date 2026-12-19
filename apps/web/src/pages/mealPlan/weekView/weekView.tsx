import type { MealPlanEntry, MealPlanSlot } from "@risu/shared/mealPlan";
import type { FC } from "react";
import type { EntryIndex } from "../utils/planEntries";
import { useEffect, useRef } from "react";
import { DayCard } from "../dayCard/dayCard";
import { weekDays } from "../utils/planRange";

interface WeekViewProps {
  anchor: string;
  today: string;
  /** The first day to show; the days of the week before it are left out */
  floor: string | null;
  slots: MealPlanSlot[];
  entries: EntryIndex;
  isShared: boolean;
  onAdd: (date: string, slot: MealPlanSlot) => void;
  onOpen: (entry: MealPlanEntry) => void;
}

/** The days of the week as cards, one under the other (from today on while past days are hidden); opens with today in view. */
export const WeekView: FC<WeekViewProps> = ({ anchor, today, floor, ...rest }) => {
  const listRef = useRef<HTMLDivElement>(null);
  // Only when the view opens: later on the person scrolls themselves
  useEffect(() => {
    listRef.current?.querySelector("[data-today=\"true\"]")?.scrollIntoView({ block: "nearest" });
  }, []);
  return (
    <div ref={listRef} className="flex flex-col gap-3">
      {weekDays(anchor).filter((date) => floor === null || date >= floor).map((date) => (
        <DayCard key={date} date={date} isToday={date === today} {...rest} />
      ))}
    </div>
  );
};
