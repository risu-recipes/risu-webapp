import type { FC } from "react";
import { addDays } from "@risu/shared/calendarDate";
import { useTranslation } from "react-i18next";
import { rangeLabel } from "@/utils/dates/dayLabels";

interface WeekLineProps {
  monday: string;
  today: string;
}

/** The dashed line above the first day of a week, with the week's dates; the one after the running week says so. */
export const WeekLine: FC<WeekLineProps> = ({ monday, today }) => {
  const { t } = useTranslation("mealPlan");
  const range = rangeLabel(monday, addDays(monday, 6));
  return <p className="week-line">{monday <= addDays(today, 7) ? t("days.nextWeek", { range }) : range}</p>;
};
