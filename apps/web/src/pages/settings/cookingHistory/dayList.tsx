import type { CookingHistoryEntry, CookingScope } from "@risu/shared/recipe";
import type { FC } from "react";
import type { DayGroup } from "./cookingDays";
import { Card } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { Section } from "@/components/layouts/section/section";
import { fullDayLabel } from "@/utils/dates/dayLabels";
import { dayName } from "./cookingDays";
import { CookingRow } from "./cookingRow";

interface EntriesCardProps {
  entries: CookingHistoryEntry[];
  scope: CookingScope;
  label: string;
}

/** The rows of one day in a card */
export const EntriesCard: FC<EntriesCardProps> = ({ entries, scope, label }) => (
  <Card className="list-card">
    <ul aria-label={label}>
      {entries.map((entry) => (
        <CookingRow key={entry.id} entry={entry} scope={scope} />
      ))}
    </ul>
  </Card>
);

interface DayListProps {
  groups: DayGroup[];
  today: string;
  scope: CookingScope;
}

/** The month's meals under a heading per day: "Today", "Yesterday" or the weekday and date. */
export const DayList: FC<DayListProps> = ({ groups, today, scope }) => {
  const { t } = useTranslation("settings");
  return (
    <>
      {groups.map(({ day, entries }) => {
        const name = dayName(day, today);
        const label = name.kind === "date" ? fullDayLabel(day) : t(`cookingHistory.${name.kind}`);
        return (
          <Section key={day} label={label}>
            <EntriesCard entries={entries} scope={scope} label={label} />
          </Section>
        );
      })}
    </>
  );
};
