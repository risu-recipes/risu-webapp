import { useEffect } from "react";

/** Page background of each theme (see index.html) */
export const THEME_COLORS = { light: "#faf6f0", dark: "#131210" } as const;

function applyThemeColor() {
  const theme = document.documentElement.getAttribute("data-theme");
  if (theme !== "light" && theme !== "dark") return;
  document.querySelectorAll("meta[name=\"theme-color\"]").forEach((meta) => meta.setAttribute("content", THEME_COLORS[theme]));
}

/**
 * Follows `data-theme`, not `useTheme`: each `useTheme` instance has its own state, so a second one goes stale
 * or overrides the user's choice
 */
export function useThemeColor() {
  useEffect(() => {
    applyThemeColor();
    const observer = new MutationObserver(applyThemeColor);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);
}
