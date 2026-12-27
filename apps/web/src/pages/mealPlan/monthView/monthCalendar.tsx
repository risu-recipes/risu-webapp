import type { MealPlanSlot } from "@risu/shared/mealPlan";
import type { FC } from "react";
import type { EntryIndex } from "../utils/planEntries";
import type { DateRange } from "../utils/planRange";
import { Calendar, Card } from "@heroui/react";
import { parseDate, toCalendarDate, toZoned } from "@internationalized/date";
import { useTranslation } from "react-i18next";
import { slotLabel, slotTint } from "../utils/planEntries";
import { MonthDay } from "./monthDay";

interface MonthCalendarProps {
  /** A date in the month to show */
  shown: string;
  today: string;
  timezone: string;
  selectedDate: string;
  slots: MealPlanSlot[];
  entries: EntryIndex;
  /** The days whose meals are known */
  loaded: DateRange;
  onShow: (date: string) => void;
  onSelect: (date: string) => void;
}

/** A calendar of the month with a dot per planned meal and what the colours of the dots mean. */
export const MonthCalendar: FC<MonthCalendarProps> = ({ shown, today, timezone, selectedDate, slots, entries, loaded, onShow, onSelect }) => {
  const { t } = useTranslation("mealPlan");
  return (
    <Card className="gap-3">
      <Calendar
        aria-label={t("month.calendar")}
        className="plan-calendar"
        firstDayOfWeek="mon"
        // With the plan's time zone, so the calendar marks the plan's today and not the device's
        value={toZoned(parseDate(selectedDate), timezone)}
        onChange={(date) => onSelect(toCalendarDate(date).toString())}
        focusedValue={parseDate(shown)}
        onFocusChange={(date) => onShow(date.toString())}
      >
        <Calendar.Header>
          <Calendar.Heading className="section-title" />
          <Calendar.NavButton slot="previous" aria-label={t("month.previous")} />
          <Calendar.NavButton slot="next" aria-label={t("month.next")} />
        </Calendar.Header>
        <Calendar.Grid weekdayStyle="short">
          <Calendar.GridHeader>{(day) => <Calendar.HeaderCell>{day}</Calendar.HeaderCell>}</Calendar.GridHeader>
          <Calendar.GridBody>{(date) => <MonthDay date={date} today={today} slots={slots} entries={entries} loaded={loaded} />}</Calendar.GridBody>
        </Calendar.Grid>
      </Calendar>
      <ul className="hint flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs" aria-label={t("month.legend")}>
        {slots.map((slot) => (
          <li key={slot.id} className="flex items-center gap-1.5">
            <span className="slot-dot" style={{ backgroundColor: `var(--tint-${slotTint(slots, slot.id)})` }} aria-hidden />
            {slotLabel(slot)}
          </li>
        ))}
      </ul>
    </Card>
  );
};
