import { useNavigate, useSearchParams } from "react-router";

/**
 * Opens cooking mode from the page of a recipe. The page's own history entry gets the steps tab first: leaving cooking
 * mode goes back to that entry and finds the steps open, instead of putting the recipe into the history a second time.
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
