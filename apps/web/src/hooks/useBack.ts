import { useLocation, useNavigate } from "react-router";

/**
 * The one way back for every back button: to the previous page when there is one in the app (so a search,
 * a filter or a scroll position there is kept), else to `fallback`, the page's logical parent. A page opened
 * from a link outside the app has no previous entry: going back there would leave the app, or do nothing.
 */
export function useBack(fallback: string): () => void {
  const navigate = useNavigate();
  // React Router gives the first entry of the app's history the key "default"
  const isFirstPage = useLocation().key === "default";
  return () => void (isFirstPage ? navigate(fallback, { replace: true }) : navigate(-1));
}
