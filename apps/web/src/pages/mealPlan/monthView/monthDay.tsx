import type { MealPlanSlot } from "@risu/shared/mealPlan";
import type { FC } from "react";
import type { EntryIndex } from "../utils/planEntries";
import { Button } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { fullDayLabel } from "@/utils/dates/dayLabels";
import { plannedSlots, slotTint } from "../utils/planEntries";

interface MonthDayProps {
  date: string;
  isToday: boolean;
  isSelected: boolean;
  /** A day of the neighbouring month that fills the grid's first or last week */
  isOutside: boolean;
  /** Before the first day the plan shows (past days are hidden): greyed out and not pickable */
  isPast: boolean;
  slots: MealPlanSlot[];
  entries: EntryIndex;
  onSelect: () => void;
}

/** A day of the month grid: its number and a dot for each planned slot. */
export const MonthDay: FC<MonthDayProps> = ({ date, isToday, isSelected, isOutside, isPast, slots, entries, onSelect }) => {
  const { t } = useTranslation("mealPlan");
  const planned = plannedSlots(entries, date, slots);
  return (
    <Button
      variant="secondary"
      className="calendar-day"
      data-today={isToday}
      data-selected={isSelected}
      data-outside={isOutside}
      isDisabled={isPast}
      aria-pressed={isSelected}
      aria-label={t("month.dayLabel", { date: fullDayLabel(date), count: planned.length })}
      onPress={onSelect}
    >
      <span>{Number(date.slice(8))}</span>
      <span className="flex h-1.5 gap-0.5" aria-hidden>
        {planned.map((slot) => (
          <span key={slot.id} className="slot-dot" style={{ backgroundColor: `var(--tint-${slotTint(slots, slot.id)})` }} />
        ))}
      </span>
    </Button>
  );
};
