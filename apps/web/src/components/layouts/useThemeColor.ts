import { useEffect } from "react";

/** The browser bar colour of the installed app and the tab: the page background of each theme (see index.html) */
export const THEME_COLORS = { light: "#faf6f0", dark: "#131210" } as const;

function applyThemeColor() {
  const theme = document.documentElement.getAttribute("data-theme");
  if (theme !== "light" && theme !== "dark") return;
  document.querySelectorAll("meta[name=\"theme-color\"]").forEach((meta) => meta.setAttribute("content", THEME_COLORS[theme]));
}

/**
 * Keeps the theme colour in step with the theme shown, which can differ from the system's. It follows
 * `data-theme` on <html> rather than calling `useTheme`: every `useTheme` instance keeps its own state
 * and reacts to system changes on its own, so a second one goes stale or overrides the user's choice.
 */
export function useThemeColor() {
  useEffect(() => {
    applyThemeColor();
    const observer = new MutationObserver(applyThemeColor);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);
}
