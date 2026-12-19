import type { FC } from "react";
import { Card, ListBox } from "@heroui/react";
import { Clock } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { updatePreferences } from "../../../api/me";
import { SettingsRow } from "../../../components/settingsRow/settingsRow";
import { TimeZoneDialog } from "../../../components/timeZoneDialog/timeZoneDialog";
import { useAuth } from "../../../contexts/authContext";
import { useToastAction } from "../../../hooks/useToastAction";

interface TimeZoneCardProps {
  timeZone: string;
  /** A household plan: its zone is the household's, set in the household settings */
  isHousehold: boolean;
  onChanged: () => void;
}

/** The time zone the plan runs on: the user's own for a personal plan (changeable here), the household's otherwise. */
export const TimeZoneCard: FC<TimeZoneCardProps> = ({ timeZone, isHousehold, onChanged }) => {
  const { t } = useTranslation("mealPlan");
  const { refresh } = useAuth();
  const { isPending, run } = useToastAction();
  const [isOpen, setIsOpen] = useState(false);

  if (isHousehold) {
    return (
      <Card>
        <p className="row-title">{timeZone}</p>
        <p className="hint">{t("settings.timezone.hintHousehold")}</p>
      </Card>
    );
  }

  const save = async (zone: string) => {
    const done = await run(() => updatePreferences({ timezone: zone }), { success: t("settings.timezone.saved"), failure: t("settings.timezone.failed") });
    if (done) {
      await refresh();
      onChanged();
    }
    return done;
  };

  return (
    <>
      <Card className="list-card">
        <ListBox aria-label={t("settings.timezone.title")}>
          <SettingsRow id="time-zone" icon={<Clock />} title={t("settings.timezone.title")} description={timeZone} onPress={() => setIsOpen(true)} />
        </ListBox>
      </Card>
      <p className="hint px-1">{t("settings.timezone.hint")}</p>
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
