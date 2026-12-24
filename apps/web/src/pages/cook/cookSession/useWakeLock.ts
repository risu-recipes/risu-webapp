import { useEffect, useState } from "react";

const isSupported = typeof navigator !== "undefined" && "wakeLock" in navigator;

/**
 * Keeps the screen on while `enabled`. Re-acquires the lock when the page
 * becomes visible again (browsers release it on hide).
 */
export function useWakeLock(enabled: boolean) {
  const [isActive, setIsActive] = useState(false);

  useEffect(() => {
    if (!isSupported || !enabled) return;

    let sentinel: WakeLockSentinel | null = null;
    let isRequesting = false;
    let isCancelled = false;

    const request = async () => {
      // Only one lock at a time: cleanup releases just the one it knows about
      if (isRequesting || (sentinel && !sentinel.released)) return;
      isRequesting = true;
      try {
        const lock = await navigator.wakeLock.request("screen");
        if (isCancelled) {
          lock.release();
          return;
        }
        sentinel = lock;
        setIsActive(true);
        // Not removed: a lock is released once and then dropped, with its listener
        // eslint-disable-next-line react/web-api-no-leaked-event-listener
        lock.addEventListener("release", () => setIsActive(false));
      } catch (error) {
        console.error(error);
      } finally {
        isRequesting = false;
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") request();
    };

    request();
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      isCancelled = true;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      sentinel?.release();
      setIsActive(false);
    };
  }, [enabled]);

  return { isSupported, isActive };
}
