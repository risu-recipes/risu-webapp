import { toast } from "@heroui/react";
import { useEffect, useRef } from "react";
import { useLocation } from "react-router";
import { isWriting } from "@/api/client";
import { isServerReachable } from "@/utils/loadPageCode";
import { isAppOutdated } from "@/utils/serverVersion";

const isEditor = (pathname: string) => pathname === "/add-recipe" || pathname.startsWith("/edit/");

/**
 * After an update of the server, the next change of page loads the new app: an installed app stays open for days and
 * would go on running the old one. A page that was just opened has nothing to lose yet, and the recipe editor and
 * cooking mode asked before they were left. It waits for the next change of page when the recipe editor opens (it may
 * start with a draft that is not saved), when a message is on screen (it may offer "Undo"), when something is still being
 * sent, when the person already does something on the new page, and when the server does not answer.
 * This cannot loop: a loaded page counts from the first version it hears, also when a cache still gave it the old app.
 */
export function useAppUpdate(): void {
  const { pathname } = useLocation();
  const shownRef = useRef(pathname);

  useEffect(() => {
    if (shownRef.current === pathname) return;
    shownRef.current = pathname;
    if (!isAppOutdated() || isEditor(pathname)) return;

    let isInUse = false;
    const noteUse = () => {
      isInUse = true;
    };
    window.addEventListener("pointerdown", noteUse);
    window.addEventListener("keydown", noteUse);
    void isServerReachable().then((isReachable) => {
      if (isReachable && !isInUse && !isWriting() && toast.getQueue().visibleToasts.length === 0) window.location.reload();
    });
    return () => {
      noteUse();
      window.removeEventListener("pointerdown", noteUse);
      window.removeEventListener("keydown", noteUse);
    };
  }, [pathname]);
}
