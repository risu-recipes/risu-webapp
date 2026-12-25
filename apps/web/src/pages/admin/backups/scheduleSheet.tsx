import type { BackupHourStep, BackupSchedule } from "@risu/shared/backupSchedule";
import type { FC, FormEvent } from "react";
import type { ScheduleDraft } from "./utils/scheduleDraft";
import { Button, Card, Form, Input, Label, TextField } from "@heroui/react";
import { backupHourSteps } from "@risu/shared/backupSchedule";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "@/components/dialogs/responsiveDialog/responsiveDialog";
import { ChipGroup } from "@/components/fields/chipGroup/chipGroup";
import { OptionSelect } from "@/components/fields/optionSelect/optionSelect";
import { SegmentedControl } from "@/components/fields/segmentedControl/segmentedControl";
import { toLanguage } from "@/i18n/i18n";
import { weekdayName } from "@/utils/dates/dayLabels";
import { timeZoneLabel } from "@/utils/timeZones/timeZones";
import { draftOf, scheduleOf } from "./utils/scheduleDraft";
import { nextRunText, scheduleSentence } from "./utils/scheduleText";

const FORM_ID = "backup-schedule-form";
const KINDS = ["hours", "day", "week", "month"] as const;
const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7];
const MONTH_DAYS = Array.from({ length: 31 }, (_, index) => String(index + 1));
/** From here on, not every month has the day */
const FIRST_MISSING_DAY = 29;

interface ScheduleSheetProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  schedule: BackupSchedule;
  /** The server's, which the times are in */
  timeZone: string;
  isPending: boolean;
  /** Answers whether it was saved; the sheet closes then */
  onSave: (schedule: BackupSchedule) => Promise<boolean>;
}

/** When the scheduled backup runs: every few hours, daily, weekly or monthly, with what that means in words. */
export const ScheduleSheet: FC<ScheduleSheetProps> = ({ isOpen, onOpenChange, schedule, timeZone, isPending, onSave }) => {
  const { t, i18n } = useTranslation(["admin", "common"]);
  const [draft, setDraft] = useState(() => draftOf(schedule));
  const update = (patch: Partial<ScheduleDraft>) => setDraft({ ...draft, ...patch });
  const next = scheduleOf(draft);

  // Closed while it was saving, the sheet may be open again by the time the answer comes
  const isShownRef = useRef(true);
  useEffect(() => {
    isShownRef.current = true;
    return () => {
      isShownRef.current = false;
    };
  }, []);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!next || isPending) return;
    if ((await onSave(next)) && isShownRef.current) onOpenChange(false);
  };

  return (
    <ResponsiveDialog isOpen={isOpen} onOpenChange={onOpenChange} title={t("backups.schedule.title")}>
      <ResponsiveDialog.Body>
        <Form id={FORM_ID} className="flex flex-col gap-4" onSubmit={(event) => void handleSubmit(event)}>
          <SegmentedControl
            label={t("backups.schedule.every")}
            options={KINDS.map((id) => ({ id, label: t(`backups.schedule.kinds.${id}`) }))}
            value={draft.every}
            onChange={(every) => update({ every })}
          />
          {draft.every === "hours" && (
            <ChipGroup
              selectionMode="single"
              layout="even"
              label={t("backups.schedule.hours")}
              options={backupHourSteps.map((hours) => ({ id: String(hours), label: t("backups.schedule.hoursShort", { count: hours }) }))}
              value={String(draft.hours)}
              onChange={(hours) => update({ hours: Number(hours) as BackupHourStep })}
            />
          )}
          {draft.every === "week" && (
            <ChipGroup
              layout="even"
              label={t("backups.schedule.weekdays")}
              options={WEEKDAYS.map((day) => ({ id: String(day), label: weekdayName(day) }))}
              value={draft.weekdays.map(String)}
              onChange={(days) => update({ weekdays: days.map(Number) })}
            />
          )}
          {draft.every === "month" && (
            <div className="flex flex-col gap-2">
              <OptionSelect label={t("backups.schedule.day")} options={MONTH_DAYS.map((id) => ({ id, label: id }))} value={String(draft.day)} onChange={(day) => update({ day: Number(day) })} />
              {draft.day >= FIRST_MISSING_DAY && <p className="hint">{t("backups.schedule.lastDay")}</p>}
            </div>
          )}
          <TextField fullWidth type="time" value={draft.time} onChange={(time) => update({ time })}>
            <Label>{t(draft.every === "hours" ? "backups.schedule.startingAt" : "backups.schedule.at")}</Label>
            <Input />
          </TextField>
        </Form>
        <Card className="mt-5" aria-live="polite">
          <Card.Content>
            <p className="row-title">{next ? scheduleSentence(next) : t(draft.every === "week" && draft.weekdays.length === 0 ? "backups.schedule.noDays" : "backups.schedule.noTime")}</p>
            {next && <p className="hint">{nextRunText(next, timeZone)}</p>}
          </Card.Content>
        </Card>
        <p className="hint mt-3">{t("backups.schedule.timeZone", { zone: timeZoneLabel(timeZone, toLanguage(i18n.language)) })}</p>
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer className="footer-split">
        <ResponsiveDialog.Cancel onPress={() => onOpenChange(false)} />
        <Button type="submit" form={FORM_ID} variant="primary" isDisabled={!next} isPending={isPending}>
          {t("common:actions.save")}
        </Button>
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
