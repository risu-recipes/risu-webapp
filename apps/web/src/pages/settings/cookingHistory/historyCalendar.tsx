import type { CookingScope } from "@risu/shared/recipe";
import type { FC } from "react";
import type { DayGroup } from "./cookingDays";
import { Button } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { fullDayLabel, weekdayShort } from "../../mealPlan/utils/planDates";
import { isInMonth, monthGrid, weekDays } from "../../mealPlan/utils/planRange";
import { countsByDay, maxDots, monthAnchor, selectedDay } from "./cookingDays";
import { EntriesCard } from "./dayList";

interface HistoryCalendarProps {
  month: string;
  today: string;
  groups: DayGroup[];
  scope: CookingScope;
  picked: string | null;
  onPick: (day: string) => void;
}

/** The month as a grid with a dot per meal (up to three) and, under it, the recipes of the picked day. */
export const HistoryCalendar: FC<HistoryCalendarProps> = ({ month, today, groups, scope, picked, onPick }) => {
  const { t } = useTranslation("settings");
  const anchor = monthAnchor(month);
  const counts = countsByDay(groups);
  const selected = selectedDay(picked, month, today, groups);
  const entries = groups.find((group) => group.day === selected)?.entries ?? [];
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-7 gap-1.5" role="group" aria-label={t("cookingHistory.grid")}>
        {weekDays(anchor).map((date) => (
          <span key={date} className="hint text-center text-xs">
            {weekdayShort(date)}
          </span>
        ))}
        {monthGrid(anchor).map((date) => {
          const count = counts.get(date) ?? 0;
          const isOutside = !isInMonth(date, anchor);
          const isFuture = date > today;
          return (
            <Button
              key={date}
              variant="secondary"
              className={isFuture && !isOutside ? "calendar-day opacity-50" : "calendar-day"}
              data-today={date === today}
              data-selected={date === selected}
              data-outside={isOutside}
              isDisabled={isOutside || isFuture}
              aria-pressed={date === selected}
              aria-label={t("cookingHistory.dayLabel", { date: fullDayLabel(date), count })}
              onPress={() => onPick(date)}
            >
              <span>{Number(date.slice(8))}</span>
              <span className="flex h-1.5 gap-0.5" aria-hidden>
                {Array.from({ length: Math.min(count, maxDots) }, (_, index) => (
                  <span key={index} className="slot-dot bg-accent" />
                ))}
              </span>
            </Button>
          );
        })}
      </div>
      <h2 className="section-label px-1">{fullDayLabel(selected)}</h2>
      {entries.length === 0 ? <p className="hint px-1">{t("cookingHistory.dayEmpty")}</p> : <EntriesCard entries={entries} scope={scope} label={fullDayLabel(selected)} />}
    </div>
  );
};
