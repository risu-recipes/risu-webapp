import { useLocation, useNavigate } from "react-router";

/** Where the browser's entry is in the app's history; React Router keeps it in the history state, also when an entry is replaced */
const historyIndex = (): unknown => (window.history.state as { idx?: number } | null)?.idx;

/**
 * The one way back for every back button: to the previous page when there is one in the app (so a search,
 * a filter or a scroll position there is kept), else to `fallback`, the page's logical parent. A page opened
 * from a link outside the app has no previous entry: going back there would leave the app, or do nothing.
 */
export function useBack(fallback: string): () => void {
  const navigate = useNavigate();
  // React Router gives the first entry of the app's history the key "default", until its address is replaced (a filter, a tab)
  const isUntouched = useLocation().key === "default";
  return () => void (isUntouched || historyIndex() === 0 ? navigate(fallback, { replace: true }) : navigate(-1));
}
