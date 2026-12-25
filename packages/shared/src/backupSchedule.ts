import { addDays, dateInZone, instantInZone, isoWeekday } from "./calendarDate";

/** Only steps that divide a day, so the times are the same every day */
export const backupHourSteps = [2, 4, 6, 8, 12] as const;
export type BackupHourStep = (typeof backupHourSteps)[number];

/** When the scheduled backup runs; `time` is `HH:MM` in the server's time zone */
export type BackupSchedule =
  | { every: "hours"; hours: BackupHourStep; time: string } |
  { every: "day"; time: string } |
  /** `weekdays` from 1 for Monday to 7 for Sunday */
  { every: "week"; weekdays: number[]; time: string } |
  /** A `day` the month does not have means its last one */
  { every: "month"; day: number; time: string };

/** No schedule waits longer than this for its next day (the 31st to the 31st) */
const maxDaysApart = 31;

/** The times of a day it runs at, in order */
export function backupTimes(schedule: BackupSchedule): string[] {
  if (schedule.every !== "hours") {
    return [schedule.time];
  }
  const [hour, minute] = schedule.time.split(":");
  return Array.from({ length: 24 / schedule.hours }, (_, index) => (Number(hour) + index * schedule.hours) % 24)
    .sort((a, b) => a - b)
    .map((start) => `${String(start).padStart(2, "0")}:${minute}`);
}

function runsOn(schedule: BackupSchedule, date: string): boolean {
  if (schedule.every === "week") {
    return schedule.weekdays.includes(isoWeekday(date));
  }
  if (schedule.every === "month") {
    const day = Number(date.slice(8));
    const isLast = addDays(date, 1).endsWith("-01");
    return day === schedule.day || (isLast && day < schedule.day);
  }
  return true;
}

function runsAround(schedule: BackupSchedule, date: string, timeZone: string): Date[] {
  return runsOn(schedule, date) ? backupTimes(schedule).map((time) => instantInZone(date, time, timeZone)) : [];
}

/** The first run after `now`; null when there is none (a week without days) */
export function nextBackupRun(schedule: BackupSchedule, now: Date, timeZone: string): Date | null {
  const today = dateInZone(now, timeZone);
  for (let days = 0; days <= maxDaysApart; days++) {
    const run = runsAround(schedule, addDays(today, days), timeZone).find((at) => at > now);
    if (run) {
      return run;
    }
  }
  return null;
}

/** The last run up to `now` */
export function lastBackupRun(schedule: BackupSchedule, now: Date, timeZone: string): Date | null {
  const today = dateInZone(now, timeZone);
  for (let days = 0; days <= maxDaysApart; days++) {
    const run = runsAround(schedule, addDays(today, -days), timeZone).findLast((at) => at <= now);
    if (run) {
      return run;
    }
  }
  return null;
}

export interface BackupReach {
  unit: "hours" | "days" | "weeks" | "months";
  count: number;
}

/** How far back `keep` backups of the schedule go, roughly */
export function backupReach(schedule: BackupSchedule, keep: number): BackupReach {
  if (schedule.every === "hours") {
    const hours = schedule.hours * keep;
    return hours < 48 ? { unit: "hours", count: hours } : { unit: "days", count: Math.floor(hours / 24) };
  }
  if (schedule.every === "week") {
    const days = Math.floor((7 * keep) / Math.max(1, schedule.weekdays.length));
    return days % 7 === 0 ? { unit: "weeks", count: days / 7 } : { unit: "days", count: days };
  }
  return { unit: schedule.every === "month" ? "months" : "days", count: keep };
}
