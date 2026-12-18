import type { MealPlanEntry, MealPlanSlot } from "@risu/shared/mealPlan";
import type { FC } from "react";
import type { EntryIndex } from "../utils/planEntries";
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

/** The seven days of the week as cards, one under the other. */
export const WeekView: FC<WeekViewProps> = ({ anchor, today, ...rest }) => (
  <div className="flex flex-col gap-3">
    {weekDays(anchor).map((date) => (
      <DayCard key={date} date={date} isToday={date === today} {...rest} />
    ))}
  </div>
);
