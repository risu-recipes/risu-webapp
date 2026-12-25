import type { BackupHourStep, BackupSchedule } from "@risu/shared/backupSchedule";

/** What the schedule sheet holds: the fields of every kind, so switching back and forth forgets nothing */
export interface ScheduleDraft {
  every: BackupSchedule["every"];
  /** `HH:MM`, or empty while the field is cleared */
  time: string;
  hours: BackupHourStep;
  weekdays: number[];
  day: number;
}

export function draftOf(schedule: BackupSchedule): ScheduleDraft {
  return { hours: 6, weekdays: [1], day: 1, ...schedule };
}

/** The schedule of the draft; null while something is missing */
export function scheduleOf({ every, time, hours, weekdays, day }: ScheduleDraft): BackupSchedule | null {
  if (time === "") return null;
  switch (every) {
    case "hours":
      return { every, hours, time };
    case "day":
      return { every, time };
    case "week":
      return weekdays.length > 0 ? { every, weekdays: weekdays.toSorted((a, b) => a - b), time } : null;
    case "month":
      return { every, day, time };
  }
}
