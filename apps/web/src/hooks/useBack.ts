import { useLocation, useNavigate } from "react-router";

/** React Router keeps the history index in the history state, also when an entry is replaced */
const historyIndex = (): unknown => (window.history.state as { idx?: number } | null)?.idx;

/**
 * Goes back within the app, which keeps search, filter and scroll. A page opened from outside has no previous
 * entry in the app, so it goes to `fallback`.
 */
export function useBack(fallback: string): () => void {
  const navigate = useNavigate();
  // The first history entry has key "default" until its address is replaced
  const isUntouched = useLocation().key === "default";
  return () => void (isUntouched || historyIndex() === 0 ? navigate(fallback, { replace: true }) : navigate(-1));
}
