import type { MealPlanEntry, MealPlanSlot } from "@risu/shared/mealPlan";
import type { FC } from "react";
import type { EntryIndex } from "../utils/planEntries";
import { isoWeekday } from "@risu/shared/calendarDate";
import { Fragment, useState } from "react";
import { DayCard } from "../dayCard/dayCard";
import { TodayButton } from "./todayButton";
import { WeekLine } from "./weekLine";

interface DayListProps {
  /** In their order, starting with today */
  days: string[];
  slots: MealPlanSlot[];
  entries: EntryIndex;
  onAdd: (date: string, slot: MealPlanSlot) => void;
  onOpen: (entry: MealPlanEntry) => void;
}

/** The days from today on as cards, one under the other, with a line where a new week starts and a way back up. */
export const DayList: FC<DayListProps> = ({ days, ...rest }) => {
  const [todayCard, setTodayCard] = useState<HTMLElement | null>(null);
  const [today] = days;
  return (
    <>
      {days.map((date) => (
        <Fragment key={date}>
          {date !== today && isoWeekday(date) === 1 && <WeekLine monday={date} today={today} />}
          <DayCard ref={date === today ? setTodayCard : undefined} date={date} today={today} {...rest} />
        </Fragment>
      ))}
      <TodayButton todayCard={todayCard} />
    </>
  );
};
