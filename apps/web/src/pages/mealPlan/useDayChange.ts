import { fromAbsolute, toCalendarDate } from "@internationalized/date";
import { useEffect } from "react";

const CHECK_MS = 60_000;
/** A new day counts a little late, so the server has it too when its clock is behind the device's */
const LATE_MS = 30_000;

const dayIn = (timezone: string) => toCalendarDate(fromAbsolute(Date.now() - LATE_MS, timezone)).toString();

/** Also fires when the new day is noticed as the page is looked at again */
export function useDayChange(timezone: string | undefined, onChange: () => void) {
  useEffect(() => {
    if (!timezone) return;
    let day = dayIn(timezone);
    const check = () => {
      const now = dayIn(timezone);
      if (now === day) return;
      day = now;
      onChange();
    };
    const timer = setInterval(check, CHECK_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [timezone, onChange]);
}
