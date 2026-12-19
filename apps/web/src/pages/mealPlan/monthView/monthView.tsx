import type { MealPlanEntry, MealPlanSlot } from "@risu/shared/mealPlan";
import type { FC } from "react";
import type { EntryIndex } from "../utils/planEntries";
import { useTranslation } from "react-i18next";
import { DayCard } from "../dayCard/dayCard";
import { fullDayLabel, weekdayShort } from "../utils/planDates";
import { slotLabel, slotTint } from "../utils/planEntries";
import { isInMonth, monthGrid, weekDays } from "../utils/planRange";
import { MonthDay } from "./monthDay";

interface MonthViewProps {
  anchor: string;
  today: string;
  selectedDate: string;
  /** The first day that can be picked; the days before it are greyed out */
  floor: string | null;
  slots: MealPlanSlot[];
  entries: EntryIndex;
  isShared: boolean;
  onSelect: (date: string) => void;
  onAdd: (date: string, slot: MealPlanSlot) => void;
  onOpen: (entry: MealPlanEntry) => void;
}

/** The month as a grid of days with a dot per planned slot, and the picked day's slots below. */
export const MonthView: FC<MonthViewProps> = ({ anchor, today, selectedDate, floor, slots, entries, isShared, onSelect, onAdd, onOpen }) => {
  const { t } = useTranslation("mealPlan");
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-7 gap-1.5" role="group" aria-label={t("month.grid")}>
        {weekDays(anchor).map((date) => (
          <span key={date} className="hint text-center text-xs">
            {weekdayShort(date)}
          </span>
        ))}
        {monthGrid(anchor).map((date) => (
          <MonthDay key={date} date={date} isToday={date === today} isSelected={date === selectedDate} isOutside={!isInMonth(date, anchor)} isPast={floor !== null && date < floor} slots={slots} entries={entries} onSelect={() => onSelect(date)} />
        ))}
      </div>
      <ul className="hint flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs" aria-label={t("month.legend")}>
        {slots.map((slot) => (
          <li key={slot.id} className="flex items-center gap-1.5">
            <span className="slot-dot" style={{ backgroundColor: `var(--tint-${slotTint(slots, slot.id)})` }} aria-hidden />
            {slotLabel(slot)}
          </li>
        ))}
      </ul>
      <p className="section-label px-1">{fullDayLabel(selectedDate)}</p>
      <DayCard date={selectedDate} hideHeader isToday={selectedDate === today} slots={slots} entries={entries} isShared={isShared} onAdd={onAdd} onOpen={onOpen} />
    </div>
  );
};
