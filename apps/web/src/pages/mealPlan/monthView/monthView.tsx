import type { MealPlanEntry, MealPlanSlot } from "@risu/shared/mealPlan";
import type { FC, ReactNode } from "react";
import type { EntryIndex } from "../utils/planEntries";
import type { DateRange } from "../utils/planRange";
import { fullDayLabel } from "@/utils/dates/dayLabels";
import { DayCard } from "../dayCard/dayCard";
import { MonthCalendar } from "./monthCalendar";

interface MonthViewProps {
  shown: string;
  today: string;
  timezone: string;
  selectedDate: string;
  slots: MealPlanSlot[];
  entries: EntryIndex;
  loaded: DateRange;
  /** Stands in for the picked day while its meals are not there (loading, or failed) */
  fallback: ReactNode;
  onShow: (date: string) => void;
  onSelect: (date: string) => void;
  onAdd: (date: string, slot: MealPlanSlot) => void;
  onOpen: (entry: MealPlanEntry) => void;
}

/** Also the way to look back */
export const MonthView: FC<MonthViewProps> = ({ shown, today, timezone, selectedDate, slots, entries, loaded, fallback, onShow, onSelect, onAdd, onOpen }) => (
  <>
    <MonthCalendar shown={shown} today={today} timezone={timezone} selectedDate={selectedDate} slots={slots} entries={entries} loaded={loaded} onShow={onShow} onSelect={onSelect} />
    <p className="section-label px-1">{fullDayLabel(selectedDate)}</p>
    {fallback ?? <DayCard date={selectedDate} today={today} hideHeader slots={slots} entries={entries} onAdd={onAdd} onOpen={onOpen} />}
  </>
);
