import type { AccessDays } from "@risu/shared/mcpAccess";
import type { FC } from "react";
import { accessDurations, accessEndsAt } from "@risu/shared/mcpAccess";
import { useTranslation } from "react-i18next";
import { formatDate } from "@/utils/dates/formatDate";
import { OptionSelect } from "../optionSelect/optionSelect";

/** A duration from now, or keeping the end a connection has */
export type AccessEndsChoice = AccessDays | "unchanged";

interface AccessEndsSelectProps {
  value: AccessEndsChoice;
  onChange: (value: AccessEndsChoice) => void;
  /** The end a connection has now (null for never); offers keeping it */
  currentEnd?: string | null;
  error?: string;
  isDisabled?: boolean;
}

/** "Access ends": 30 days, 90 days, a year or never, each with the date it gives. */
export const AccessEndsSelect: FC<AccessEndsSelectProps> = ({ value, onChange, currentEnd, error, isDisabled }) => {
  const { t } = useTranslation("integrations");
  const labelOf = (choice: AccessEndsChoice): string => {
    if (choice === "unchanged") return currentEnd ? t("access.unchanged", { date: formatDate(currentEnd) }) : t("access.unchangedNever");
    const end = accessEndsAt(choice);
    if (!end) return t("access.never");
    const date = formatDate(end.toISOString());
    return choice === 365 ? t("access.endsInYear", { date }) : t("access.endsInDays", { count: choice, date });
  };
  const choices: AccessEndsChoice[] = [...(currentEnd !== undefined ? (["unchanged"] as const) : []), ...accessDurations];
  return (
    <OptionSelect
      label={t("access.endsLabel")}
      options={choices.map((choice) => ({ id: String(choice), label: labelOf(choice) }))}
      value={String(value)}
      onChange={(id) => onChange(id === "unchanged" ? id : (Number(id) as AccessDays))}
      error={error}
      isDisabled={isDisabled}
    />
  );
};
