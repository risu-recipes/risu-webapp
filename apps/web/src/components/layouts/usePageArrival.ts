import { useEffect, useRef } from "react";
import { useLocation } from "react-router";
import { i18n } from "@/i18n/i18n";

/** How long a page may take (its code, its data) before its heading counts as missing */
const headingWait = 5000;

/** Names the browser tab after the heading and moves focus to it, unless focus is already somewhere inside */
export function arriveAt(heading: HTMLElement, root: HTMLElement, moveFocus: boolean): void {
  const title = heading.textContent?.trim();
  if (title) document.title = `${title} · ${i18n.t("common:appName")}`;
  const active = document.activeElement;
  if (!moveFocus || (active && active !== document.body && root.contains(active))) return;
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
}

/**
 * After every change of page: names the browser tab after the page's main heading, and moves focus to that
 * heading so a screen reader announces the new page. Focus stays where it is on the first page, and when the
 * new page already put it somewhere inside (an autofocused field).
 */
export function usePageArrival(main: React.RefObject<HTMLElement | null>): void {
  const { pathname } = useLocation();
  const isFirstRef = useRef(true);

  useEffect(() => {
    const moveFocus = !isFirstRef.current;
    isFirstRef.current = false;
    document.title = i18n.t("common:appName");
    const root = main.current;
    if (!root) return;

    const found = root.querySelector("h1");
    if (found) {
      arriveAt(found, root, moveFocus);
      return;
    }
    // A lazy page or one that loads its data shows the heading later
    const observer = new MutationObserver(() => {
      const heading = root.querySelector("h1");
      if (!heading) return;
      observer.disconnect();
      arriveAt(heading, root, moveFocus);
    });
    observer.observe(root, { childList: true, subtree: true });
    const timer = window.setTimeout(() => observer.disconnect(), headingWait);
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, [pathname, main]);
}
