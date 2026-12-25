import { useEffect, useState } from "react";
import { getMe } from "@/api/me";
import { loginPath } from "@/utils/auth/accessRules";

const ASK_EVERY_MS = 1000;
/** After this long the page says that something may be wrong; it goes on asking */
export const LATE_AFTER_MS = 2 * 60 * 1000;
/** So many answers in a row that still know the session: the server has not restarted, or did so without the backup */
export const UNCHANGED_AFTER = 30;

export type RestoringState = "waiting" | "late" | "unchanged";

/**
 * Waits for the server to come back after a restore. It has when it no longer knows the session: the restored database
 * has none. Then the app loads again at the login, so nothing of the state before stays on screen.
 */
export function useRestoring(): RestoringState {
  const [isLate, setIsLate] = useState(false);
  const [isUnchanged, setIsUnchanged] = useState(false);

  useEffect(() => {
    let isOver = false;
    let answers = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ask = async () => {
      // Anything but an answer means that it is still on its way
      const user = await getMe().catch(() => undefined);
      if (isOver) return;
      if (user === null) {
        window.location.assign(loginPath("/admin/backups"));
        return;
      }
      answers = user ? answers + 1 : 0;
      setIsUnchanged(answers >= UNCHANGED_AFTER);
      timer = setTimeout(() => void ask(), ASK_EVERY_MS);
    };
    timer = setTimeout(() => void ask(), ASK_EVERY_MS);
    const late = setTimeout(setIsLate, LATE_AFTER_MS, true);
    return () => {
      isOver = true;
      clearTimeout(timer);
      clearTimeout(late);
    };
  }, []);

  if (isUnchanged) return "unchanged";
  return isLate ? "late" : "waiting";
}
