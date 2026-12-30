import { toast } from "@heroui/react";
import { useEffect, useRef } from "react";
import { useLocation } from "react-router";
import { isWriting } from "@/api/client";
import { isServerReachable } from "@/utils/loadPageCode";
import { isAppOutdated } from "@/utils/serverVersion";

const isEditor = (pathname: string) => pathname === "/add-recipe" || pathname === "/add-recipe/ai" || pathname.startsWith("/ai-chat") || pathname.startsWith("/edit/");

/**
 * Loads an updated app on the next page change, but not when a draft, toast, upload or user action could be
 * lost. No loop: a loaded page counts from the first version it hears, even if cached old.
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
