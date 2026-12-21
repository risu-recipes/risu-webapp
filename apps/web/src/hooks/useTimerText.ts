import { useTranslation } from "react-i18next";
import { intlLocale } from "../i18n/i18n";
import { durationParts, isMinuteRange } from "../utils/cookTimers/timerText";

/** Timer lengths in words of the app language: "15 min", "2½ min", "10–15 min", "1 h 30 min", and clock times */
export function useTimerText() {
  const { t } = useTranslation("recipe");

  const duration = (seconds: number): string => {
    const parts = durationParts(seconds);
    switch (parts.kind) {
      case "seconds":
        return t("timer.seconds", { value: parts.value });
      case "minutes":
        return t("timer.minutes", { value: parts.value });
      case "minutesSeconds":
        return t("timer.minutesSeconds", { minutes: parts.minutes, seconds: parts.seconds });
      case "hours":
        return t("timer.hours", { value: parts.value });
      case "hoursMinutes":
        return t("timer.hoursMinutes", { hours: parts.hours, minutes: parts.minutes });
    }
  };

  /** One time, or a range with the unit once where both ends allow it */
  const span = (seconds: number, maxSeconds?: number): string => {
    if (maxSeconds === undefined) return duration(seconds);
    if (isMinuteRange(seconds, maxSeconds)) return t("timer.minuteRange", { from: seconds / 60, to: maxSeconds / 60 });
    return t("timer.range", { from: duration(seconds), to: duration(maxSeconds) });
  };

  /** The clock time something happens at, in the way the language writes times ("18:42", "6:42 PM") */
  const clockTime = (ms: number) => new Intl.DateTimeFormat(intlLocale(), { timeStyle: "short" }).format(new Date(ms));

  return { duration, span, clockTime };
}
