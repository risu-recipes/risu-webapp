import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router";
import { selectionIdOf } from "@/utils/selectingState";

/** Scroll offsets by history entry */
const positions = new Map<string, number>();

const restoreWait = 1000;

/** Router keeps the window offset across pages: push starts at top, pop restores, replace stays put */
export function useScrollRestoration(): void {
  const { key, pathname, state } = useLocation();
  const type = useNavigationType();
  const keyRef = useRef(key);
  const isFirstRef = useRef(true);
  const isSelecting = selectionIdOf(state) !== undefined;
  const lastRef = useRef({ pathname, isSelecting });
  const pendingRef = useRef<number | null>(null);

  useEffect(() => {
    // The browser cannot restore a reload's position in time for a lazy page
    const previous = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    const remember = () => positions.set(keyRef.current, window.scrollY);
    window.addEventListener("scroll", remember, { passive: true });
    return () => {
      window.removeEventListener("scroll", remember);
      window.history.scrollRestoration = previous;
    };
  }, []);

  useLayoutEffect(() => {
    keyRef.current = key;
    // Selection adds a history entry but is not another page
    const staysPut = lastRef.current.pathname === pathname && lastRef.current.isSelecting !== isSelecting;
    lastRef.current = { pathname, isSelecting };
    if (isFirstRef.current) {
      isFirstRef.current = false;
      return;
    }
    if (staysPut) {
      pendingRef.current = null;
      positions.set(key, window.scrollY);
      return;
    }
    if (type === "PUSH") {
      pendingRef.current = null;
      window.scrollTo({ top: 0 });
      return;
    }
    if (type === "REPLACE" && pendingRef.current === null) {
      // New history entry, same place: nothing scrolled yet
      positions.set(key, window.scrollY);
      return;
    }
    const target = (type === "REPLACE" ? pendingRef.current : positions.get(key)) ?? 0;
    pendingRef.current = null;
    window.scrollTo({ top: target });
    if (target === 0) return;
    // Pages grow as data and code load; wait until tall enough
    const started = Date.now();
    const isTallEnough = () => document.documentElement.scrollHeight - window.innerHeight >= target;
    if (isTallEnough()) return;
    pendingRef.current = target;
    const timer = window.setInterval(() => {
      if (isTallEnough()) window.scrollTo({ top: target });
      if (isTallEnough() || Date.now() - started > restoreWait) stop();
    }, 50);
    // Do not pull back a user who scrolls
    const stop = () => {
      window.clearInterval(timer);
      pendingRef.current = null;
    };
    window.addEventListener("wheel", stop, { once: true, passive: true });
    window.addEventListener("touchstart", stop, { once: true, passive: true });
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("wheel", stop);
      window.removeEventListener("touchstart", stop);
    };
  }, [key, type, pathname, isSelecting]);
}
