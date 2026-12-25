import type { BackupSchedule } from "@risu/shared/backupSchedule";
import type { Language } from "@/i18n/languages";
import { backupReach, backupTimes, nextBackupRun } from "@risu/shared/backupSchedule";
import { addDays, clockInZone } from "@risu/shared/calendarDate";
import { i18n } from "@/i18n/i18n";
import { fullDayLabel, weekdayLongName, weekdayName } from "@/utils/dates/dayLabels";
import { andList } from "@/utils/lists";
import { browserTimeZone, offsetOf, timeZoneLabel } from "@/utils/timeZones/timeZones";

const sorted = (weekdays: readonly number[]) => weekdays.toSorted((a, b) => a - b);

/** The names of more do not fit next to the title on a phone */
const MAX_NAMED_DAYS = 2;

/** The schedule in a few words, for the end of a row: "Mon and Thu, 03:00" */
export function scheduleValue(schedule: BackupSchedule): string {
  const { time } = schedule;
  switch (schedule.every) {
    case "hours":
      return i18n.t("admin:backups.schedule.value.hours", { count: schedule.hours });
    case "day":
      return i18n.t("admin:backups.schedule.value.day", { time });
    case "week":
      if (schedule.weekdays.length === 7) return i18n.t("admin:backups.schedule.value.day", { time });
      return schedule.weekdays.length > MAX_NAMED_DAYS
        ? i18n.t("admin:backups.schedule.value.days", { count: schedule.weekdays.length, time })
        : i18n.t("admin:backups.schedule.value.week", { days: andList(sorted(schedule.weekdays).map(weekdayName)), time });
    case "month":
      return i18n.t("admin:backups.schedule.value.month", { day: schedule.day, time });
  }
}

/** The schedule as a sentence: "Every Monday and Thursday at 03:00" */
export function scheduleSentence(schedule: BackupSchedule): string {
  const { time } = schedule;
  switch (schedule.every) {
    case "hours":
      return i18n.t("admin:backups.schedule.sentence.hours", { times: andList(backupTimes(schedule)) });
    case "day":
      return i18n.t("admin:backups.schedule.sentence.day", { time });
    case "week":
      return schedule.weekdays.length === 7
        ? i18n.t("admin:backups.schedule.sentence.day", { time })
        : i18n.t("admin:backups.schedule.sentence.week", { days: andList(sorted(schedule.weekdays).map(weekdayLongName)), time });
    case "month":
      return i18n.t("admin:backups.schedule.sentence.month", { day: schedule.day, time });
  }
}

/** When the next one is made, by the server's clock like the schedule itself: "Next: tomorrow, 03:00". Empty in a zone this browser does not know. */
export function nextRunText(schedule: BackupSchedule, timeZone: string, now = new Date()): string {
  const run = offsetOf(timeZone, now) === null ? null : nextBackupRun(schedule, now, timeZone);
  if (!run) return "";
  const { date, time } = clockInZone(run, timeZone);
  const today = clockInZone(now, timeZone).date;
  if (date === today) return i18n.t("admin:backups.schedule.next.today", { time });
  if (date === addDays(today, 1)) return i18n.t("admin:backups.schedule.next.tomorrow", { time });
  return i18n.t("admin:backups.schedule.next.later", { day: fullDayLabel(date), time });
}

/** The time zone of the server when its clocks show another time than here: "Berlin (GMT+1)" */
export function otherZone(timeZone: string, language: Language, now = new Date()): string {
  return offsetOf(timeZone, now) === offsetOf(browserTimeZone(), now) ? "" : timeZoneLabel(timeZone, language, now);
}

/** How far back the kept ones go: "About 7 days back" */
export function reachText(schedule: BackupSchedule, keep: number): string {
  const { unit, count } = backupReach(schedule, keep);
  return i18n.t(`admin:backups.automatic.reach.${unit}`, { count });
}
