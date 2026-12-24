import type { MealPlanEntry, MealPlanSlot } from "@risu/shared/mealPlan";
import type { FC } from "react";
import type { EntryIndex } from "../utils/planEntries";
import { Card } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { dayLabel, fullDayLabel } from "@/utils/dates/dayLabels";
import { SlotRow } from "../slotRow/slotRow";
import { entryAt } from "../utils/planEntries";

interface DayCardProps {
  date: string;
  isToday: boolean;
  slots: MealPlanSlot[];
  entries: EntryIndex;
  /** Leave out the header with the day's name (the month view names the day above the card) */
  hideHeader?: boolean;
  onAdd: (date: string, slot: MealPlanSlot) => void;
  onOpen: (entry: MealPlanEntry) => void;
}

/** A day with a row per slot; today is outlined, and says so in its name for screen readers. */
export const DayCard: FC<DayCardProps> = ({ date, isToday, slots, entries, hideHeader, onAdd, onOpen }) => {
  const { t } = useTranslation("mealPlan");
  const title = hideHeader ? fullDayLabel(date) : dayLabel(date);
  const name = isToday ? t("todayName", { date: title }) : title;
  return (
    <Card className="list-card plan-day" data-today={isToday} role="group" aria-label={name}>
      {!hideHeader && (
        <div className="list-row min-h-11 px-3">
          <h2 className="row-title">{title}</h2>
        </div>
      )}
      {slots.map((slot) => (
        <SlotRow key={slot.id} date={date} slot={slot} entry={entryAt(entries, date, slot.id)} onAdd={() => onAdd(date, slot)} onOpen={onOpen} />
      ))}
    </Card>
  );
};
