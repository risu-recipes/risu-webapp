import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router";
import { selectionIdOf } from "@/utils/recipeUtils/selectingState";

/** Where each page of this visit was scrolled to, by its history entry */
const positions = new Map<string, number>();

/** How long a page that is still loading gets to grow tall enough for the scroll position to come back */
const restoreWait = 1000;

/**
 * The page scrolls as a whole (the window), and React Router keeps that offset across navigations, so a page
 * opened from a scrolled one began halfway down: its header out of view. A new page (push) now starts at the
 * top, going back (pop) returns to where the page was left, and a replace (a filter in the address) stays put, or goes
 * on returning when the page replaced its address right after going back.
 */
export function useScrollRestoration(): void {
  const { key, pathname, state } = useLocation();
  const type = useNavigationType();
  const keyRef = useRef(key);
  const isFirstRef = useRef(true);
  const isSelecting = selectionIdOf(state) !== undefined;
  const lastRef = useRef({ pathname, isSelecting });
  /** The place a page that is still growing is on its way back to */
  const pendingRef = useRef<number | null>(null);

  useEffect(() => {
    // The browser would restore the position of a reload on its own, but not that of a lazy page in time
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
    // Selecting recipes is a history entry, but not another page: the list stays where it is when it starts and when it ends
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
      // The same place under a new history entry, which has seen no scrolling of its own yet
      positions.set(key, window.scrollY);
      return;
    }
    const target = (type === "REPLACE" ? pendingRef.current : positions.get(key)) ?? 0;
    pendingRef.current = null;
    window.scrollTo({ top: target });
    if (target === 0) return;
    // A page that loads its data or its code grows after the first render; wait until it is tall enough to reach the place
    const started = Date.now();
    const isTallEnough = () => document.documentElement.scrollHeight - window.innerHeight >= target;
    if (isTallEnough()) return;
    pendingRef.current = target;
    const timer = window.setInterval(() => {
      if (isTallEnough()) window.scrollTo({ top: target });
      if (isTallEnough() || Date.now() - started > restoreWait) stop();
    }, 50);
    // Whoever scrolls on their own is not pulled back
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
