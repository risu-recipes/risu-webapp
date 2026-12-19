import type { MealPlanEntry, MealPlanSlot } from "@risu/shared/mealPlan";
import type { FC } from "react";
import type { EntryIndex } from "../utils/planEntries";
import { Card, Chip } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { SlotRow } from "../slotRow/slotRow";
import { dayLabel, fullDayLabel } from "../utils/planDates";
import { entryAt, plannedCount } from "../utils/planEntries";

interface DayCardProps {
  date: string;
  isToday: boolean;
  slots: MealPlanSlot[];
  entries: EntryIndex;
  isShared: boolean;
  /** Leave out the header with the day's name and count (the month view names the day above the card) */
  hideHeader?: boolean;
  onAdd: (date: string, slot: MealPlanSlot) => void;
  onOpen: (entry: MealPlanEntry) => void;
}

/** A day with a row per slot and how many of them are planned. */
export const DayCard: FC<DayCardProps> = ({ date, isToday, slots, entries, isShared, hideHeader, onAdd, onOpen }) => {
  const { t } = useTranslation("mealPlan");
  const title = hideHeader ? fullDayLabel(date) : dayLabel(date);
  return (
    <Card className="list-card plan-day" data-today={isToday} role="group" aria-label={title}>
      {!hideHeader && (
        <div className="flex items-center gap-2 px-3 py-2.5">
          <h2 className="row-title">{title}</h2>
          {isToday && <Chip size="sm" color="accent" variant="soft">{t("today")}</Chip>}
          <span className="hint ms-auto">{t("planned", { count: plannedCount(entries, date, slots), total: slots.length })}</span>
        </div>
      )}
      {slots.map((slot) => (
        <SlotRow key={slot.id} date={date} slot={slot} entry={entryAt(entries, date, slot.id)} isShared={isShared} onAdd={() => onAdd(date, slot)} onOpen={onOpen} />
      ))}
    </Card>
  );
};
