import { i18n } from "../i18n/i18n";

/** Short time since `date`, e.g. "5 mins". */
export function elapsedTimeString(date: Date, now: Date = new Date()): string {
  const diff = now.getTime() - date.getTime();

  const seconds = Math.floor(diff / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  const weeks = Math.floor(days / 7);
  const months = Math.floor(days / 30);
  const years = Math.floor(days / 365);

  if (years > 0) return i18n.t("elapsed.years", { count: years });
  if (months > 0) return i18n.t("elapsed.months", { count: months });
  if (weeks > 0) return i18n.t("elapsed.weeks", { count: weeks });
  if (days > 0) return i18n.t("elapsed.days", { count: days });
  if (hours > 0) return i18n.t("elapsed.hours", { count: hours });
  if (minutes > 0) return i18n.t("elapsed.minutes", { count: minutes });
  return i18n.t("elapsed.seconds", { count: seconds });
}
