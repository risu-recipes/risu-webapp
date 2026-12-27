import { useEffect, useRef } from "react";
import { useLocation } from "react-router";
import { i18n } from "@/i18n/i18n";

/** How long a page may take (its code, its data) before its heading counts as missing */
const headingWait = 5000;

/** Focus is not moved if it is already inside */
export function arriveAt(heading: HTMLElement, root: HTMLElement, moveFocus: boolean): void {
  const title = heading.textContent?.trim();
  if (title) document.title = `${title} · ${i18n.t("common:appName")}`;
  const active = document.activeElement;
  if (!moveFocus || (active && active !== document.body && root.contains(active))) return;
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
}

/** Focus moves to the heading so screen readers announce the page */
export function usePageArrival(main: React.RefObject<HTMLElement | null>): void {
  const { pathname } = useLocation();
  const isFirstRef = useRef(true);

  useEffect(() => {
    const moveFocus = !isFirstRef.current;
    isFirstRef.current = false;
    document.title = i18n.t("common:appName");
    const root = main.current;
    if (!root) return;

    // A page may show an empty heading until its data is there
    const findHeading = () => [...root.querySelectorAll("h1")].find((heading) => heading.textContent?.trim());
    const found = findHeading();
    if (found) {
      arriveAt(found, root, moveFocus);
      return;
    }
    // Lazy or data-loading pages show the heading later
    const observer = new MutationObserver(() => {
      const heading = findHeading();
      if (!heading) return;
      observer.disconnect();
      arriveAt(heading, root, moveFocus);
    });
    observer.observe(root, { childList: true, characterData: true, subtree: true });
    const timer = window.setTimeout(() => observer.disconnect(), headingWait);
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, [pathname, main]);
}
