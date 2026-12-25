import type { BackupSettings, BackupSettingsInfo } from "@risu/shared/backup";
import type { FC } from "react";
import { Card, ListBox } from "@heroui/react";
import { maxScheduledBackups, maxUpdateBackups } from "@risu/shared/backup";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { SwitchRow } from "@/components/fields/switchRow/switchRow";
import { Section } from "@/components/layouts/section/section";
import { SettingsRow } from "@/components/lists/settingsRow/settingsRow";
import { toLanguage } from "@/i18n/i18n";
import { KeepRow } from "./keepRow";
import { ScheduleSheet } from "./scheduleSheet";
import { nextRunText, otherZone, reachText, scheduleValue } from "./utils/scheduleText";

interface AutoBackupSettingsProps {
  info: BackupSettingsInfo;
  isSaving: boolean;
  /** Saves at once; answers whether it worked */
  onChange: (patch: Partial<BackupSettings>) => Promise<boolean>;
}

/** What the server backs up on its own: on a schedule, and before an update. */
export const AutoBackupSettings: FC<AutoBackupSettingsProps> = ({ info: { settings, timeZone }, isSaving, onChange }) => {
  const { t, i18n } = useTranslation("admin");
  const [isScheduleOpen, setIsScheduleOpen] = useState(false);
  const { scheduled, schedule, scheduledKeep, beforeUpdate, updateKeep } = settings;
  const nextRun = nextRunText(schedule, timeZone);
  const zone = otherZone(timeZone, toLanguage(i18n.language));

  return (
    <Section label={t("backups.automatic.title")}>
      <Card className="list-card">
        <div className="list-row min-h-14 px-4 py-2.5">
          <SwitchRow
            label={t("backups.automatic.scheduled")}
            description={scheduled && nextRun && <span className="hint">{zone ? `${nextRun} · ${zone}` : nextRun}</span>}
            isSelected={scheduled}
            onChange={(isOn) => void onChange({ scheduled: isOn })}
          />
        </div>
        {scheduled && (
          <>
            <div className="list-row">
              <ListBox className="p-0" aria-label={t("backups.schedule.title")}>
                <SettingsRow id="schedule" title={t("backups.schedule.title")} end={<span className="row-value">{scheduleValue(schedule)}</span>} onPress={() => setIsScheduleOpen(true)} />
              </ListBox>
            </div>
            <KeepRow
              label={t("backups.automatic.scheduledKeep")}
              hint={reachText(schedule, scheduledKeep)}
              value={scheduledKeep}
              max={maxScheduledBackups}
              onChange={(keep) => void onChange({ scheduledKeep: keep })}
            />
          </>
        )}
        <div className="list-row min-h-14 px-4 py-2.5">
          <SwitchRow
            label={t("backups.automatic.beforeUpdate")}
            description={<span className="hint">{t("backups.automatic.beforeUpdateHint")}</span>}
            isSelected={beforeUpdate}
            onChange={(isOn) => void onChange({ beforeUpdate: isOn })}
          />
        </div>
        {beforeUpdate && (
          <KeepRow label={t("backups.automatic.updateKeep")} value={updateKeep} max={maxUpdateBackups} onChange={(keep) => void onChange({ updateKeep: keep })} />
        )}
      </Card>
      <p className="hint px-1">{t("backups.automatic.hint")}</p>

      {/* Keyed so each opening starts from the current schedule */}
      <ScheduleSheet
        key={String(isScheduleOpen)}
        isOpen={isScheduleOpen}
        onOpenChange={setIsScheduleOpen}
        schedule={schedule}
        timeZone={timeZone}
        isPending={isSaving}
        onSave={(next) => onChange({ schedule: next })}
      />
    </Section>
  );
};
