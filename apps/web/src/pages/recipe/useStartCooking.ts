import { useNavigate, useSearchParams } from "react-router";

/**
 * Sets the steps tab on the page's history entry first, so leaving cooking mode returns to the open steps
 * without a second entry
 */
export function useStartCooking(cookPath: string): () => void {
  const navigate = useNavigate();
  const [, setSearchParams] = useSearchParams();
  return () => {
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      next.set("tab", "steps");
      return next;
    }, { replace: true });
    void navigate(cookPath);
  };
}
