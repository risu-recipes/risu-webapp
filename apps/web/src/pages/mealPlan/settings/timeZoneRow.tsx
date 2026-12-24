import type { MealPlanInfo } from "@risu/shared/mealPlan";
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
  plan: Pick<MealPlanInfo, "household" | "timezone">;
  onChanged: () => void;
}

/**
 * The time zone the plan runs on. It is an account's own, changed in a dialog: the user's for a personal plan, the
 * manager's for a household's. The other members only see it, with a line that says whose it is.
 */
export const TimeZoneRow: FC<TimeZoneRowProps> = ({ plan, onChanged }) => {
  const { t, i18n } = useTranslation("mealPlan");
  const { user, refresh } = useAuth();
  const { isPending, run } = useToastAction();
  const [isOpen, setIsOpen] = useState(false);
  const { timezone } = plan;
  const manager = plan.household?.manager;
  const title = t("settings.timezone.title");
  const value = <span className="row-value">{timeZoneLabel(timezone, toLanguage(i18n.language))}</span>;

  if (manager && manager.userId !== user?.id) {
    return (
      <div className="list-row min-h-14 px-4 py-2.5">
        <div className="min-w-0 flex-1">
          <p className="row-title">{title}</p>
          <p className="hint">{t("settings.timezone.followsManager", { name: manager.displayName })}</p>
        </div>
        {value}
      </div>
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
      <ListBox className="p-0" aria-label={title}>
        <SettingsRow id="time-zone" title={title} end={value} onPress={() => setIsOpen(true)} />
      </ListBox>
      {/* Keyed so each opening starts from the current value */}
      <TimeZoneDialog key={`${isOpen}-${timezone}`} timeZone={timezone} isOpen={isOpen} onOpenChange={setIsOpen} title={title} label={title} hint={t("settings.timezone.hint")} isPending={isPending} onSave={save} />
    </>
  );
};
