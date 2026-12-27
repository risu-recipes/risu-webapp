import type { CalendarDate } from "@internationalized/date";
import type { MealPlanSlot } from "@risu/shared/mealPlan";
import type { FC } from "react";
import type { EntryIndex } from "../utils/planEntries";
import type { DateRange } from "../utils/planRange";
import { Calendar } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { plannedSlots, slotTint } from "../utils/planEntries";

interface MonthDayProps {
  date: CalendarDate;
  today: string;
  slots: MealPlanSlot[];
  entries: EntryIndex;
  /** The days whose meals are known */
  loaded: DateRange;
}

/** A day of the calendar: its number and a dot for each planned slot. Past days are quieter. */
export const MonthDay: FC<MonthDayProps> = ({ date, today, slots, entries, loaded }) => {
  const { t } = useTranslation("mealPlan");
  const day = date.toString();
  const planned = plannedSlots(entries, day, slots);
  const isLoaded = day >= loaded.from && day <= loaded.to;
  return (
    <Calendar.Cell
      date={date}
      data-past={day < today}
      // The calendar names the day itself and takes no other name, so the number of meals is added to it here once it is known
      render={(props) => <div {...props} aria-label={isLoaded ? t("month.dayLabel", { date: props["aria-label"], count: planned.length }) : props["aria-label"]} />}
    >
      {({ formattedDate, isOutsideMonth }) => (
        <>
          <span>{formattedDate}</span>
          <span className="flex h-1.5 gap-0.5" aria-hidden>
            {!isOutsideMonth && planned.map((slot) => <span key={slot.id} className="slot-dot" style={{ backgroundColor: `var(--tint-${slotTint(slots, slot.id)})` }} />)}
          </span>
        </>
      )}
    </Calendar.Cell>
  );
};
