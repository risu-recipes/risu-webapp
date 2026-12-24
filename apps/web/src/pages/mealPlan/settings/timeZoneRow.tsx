import type { FC } from "react";
import { ListBox } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { updatePreferences } from "../../../api/me";
import { SettingsRow } from "../../../components/settingsRow/settingsRow";
import { TimeZoneDialog } from "../../../components/timeZoneDialog/timeZoneDialog";
import { useAuth } from "../../../contexts/authContext";
import { useToastAction } from "../../../hooks/useToastAction";
import { toLanguage } from "../../../i18n/i18n";
import { timeZoneLabel } from "../../../utils/timeZones/timeZones";

interface TimeZoneRowProps {
  timeZone: string;
  /** A household plan: its zone is the household's, set in the household settings */
  isHousehold: boolean;
  onChanged: () => void;
}

/** The time zone the plan runs on: the user's own for a personal plan (a dialog changes it), else the household's, whose settings the row opens. */
export const TimeZoneRow: FC<TimeZoneRowProps> = ({ timeZone, isHousehold, onChanged }) => {
  const { t, i18n } = useTranslation("mealPlan");
  const { refresh } = useAuth();
  const { isPending, run } = useToastAction();
  const [isOpen, setIsOpen] = useState(false);

  const save = async (zone: string) => {
    const done = await run(() => updatePreferences({ timezone: zone }), { success: t("settings.timezone.saved"), failure: t("settings.timezone.failed") });
    if (done) {
      await refresh();
      onChanged();
    }
    return done;
  };

  const row = { id: "time-zone", title: t("settings.timezone.title"), end: <span className="row-value">{timeZoneLabel(timeZone, toLanguage(i18n.language))}</span> };
  return (
    <>
      <ListBox className="p-0" aria-label={t("settings.timezone.title")}>
        {isHousehold ? <SettingsRow {...row} href="/settings/household" /> : <SettingsRow {...row} onPress={() => setIsOpen(true)} />}
      </ListBox>
      {/* Keyed so each opening starts from the current value */}
      <TimeZoneDialog
        key={`${isOpen}-${timeZone}`}
        timeZone={timeZone}
        isOpen={isOpen}
        onOpenChange={setIsOpen}
        title={t("settings.timezone.title")}
        label={t("settings.timezone.title")}
        hint={t("settings.timezone.hint")}
        isPending={isPending}
        onSave={save}
      />
    </>
  );
};
