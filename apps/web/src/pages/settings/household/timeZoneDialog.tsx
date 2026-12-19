import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { TimeZoneDialog as SharedTimeZoneDialog } from "../../../components/timeZoneDialog/timeZoneDialog";
import { useHouseholdActions } from "./useHouseholdActions";

interface TimeZoneDialogProps {
  timeZone: string;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onChanged: () => void;
}

/** Picks the household's time zone, which decides what "today" is for the shared meal plan. */
export const TimeZoneDialog: FC<TimeZoneDialogProps> = ({ timeZone, isOpen, onOpenChange, onChanged }) => {
  const { t } = useTranslation("household");
  const { isPending, setTimeZone } = useHouseholdActions(onChanged);
  return <SharedTimeZoneDialog timeZone={timeZone} isOpen={isOpen} onOpenChange={onOpenChange} title={t("timeZone.title")} label={t("timeZone.label")} hint={t("timeZone.hint")} isPending={isPending} onSave={setTimeZone} />;
};
