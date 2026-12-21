import type { CookTimer } from "../../../utils/cookTimers/cookTimer";
import { useTranslation } from "react-i18next";
import { useTimerText } from "../../../hooks/useTimerText";
import { endedAgoMs } from "../../../utils/cookTimers/cookTimer";

/** "ended 2 min ago" for a timer that ended while the page was gone, in whole minutes */
export function useEndedText() {
  const { t } = useTranslation("recipe");
  const text = useTimerText();
  return (timer: CookTimer, now: number) => {
    const minutes = Math.floor(endedAgoMs(timer, now) / 60_000);
    return minutes < 1 ? t("timer.endedJustNow") : t("timer.endedWhileAway", { duration: text.duration(minutes * 60) });
  };
}
