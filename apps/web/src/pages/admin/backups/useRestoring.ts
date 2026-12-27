import { useEffect, useState } from "react";
import { getMe } from "@/api/me";
import { loginPath } from "@/utils/auth/accessRules";

const ASK_EVERY_MS = 1000;
/** Then the page warns but keeps asking */
export const LATE_AFTER_MS = 2 * 60 * 1000;
/** After this many answers with a live session, the restart did not happen or did not use the backup */
export const UNCHANGED_AFTER = 30;

export type RestoringState = "waiting" | "late" | "unchanged";

/** The server is back once the session is unknown (a restored DB has none); reload to login to drop old state */
export function useRestoring(): RestoringState {
  const [isLate, setIsLate] = useState(false);
  const [isUnchanged, setIsUnchanged] = useState(false);

  useEffect(() => {
    let isOver = false;
    let answers = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ask = async () => {
      // No answer means the server is still restarting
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
