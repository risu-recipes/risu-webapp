import { useCallback, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router";
import { newSelectingState, selectionIdOf } from "@/utils/recipeUtils/selectingState";

/**
 * Whether recipes are being selected, which is an entry of its own in the history: `start` adds it and `end` goes back
 * over it, like the back button. A reload keeps the entry, so it goes on with nothing selected.
 */
export function useSelectingEntry(isEnabled: boolean) {
  const { pathname, search, state, key } = useLocation();
  const navigate = useNavigate();
  const id = isEnabled ? selectionIdOf(state) : undefined;
  // What is true now, for an action that ends the selection when its request is answered: the page may be another one by then
  const currentRef = useRef(id);
  /** A second press before the page has followed the first would go two entries far */
  const isMovingRef = useRef(false);
  useEffect(() => {
    currentRef.current = id;
    isMovingRef.current = false;
    return () => {
      currentRef.current = undefined;
    };
  }, [id, key]);

  /** Answers the id of the new selection; undefined when one is on already */
  const start = (): string | undefined => {
    if (currentRef.current !== undefined || isMovingRef.current) return undefined;
    isMovingRef.current = true;
    const next = newSelectingState();
    void navigate({ pathname, search }, { state: next });
    return next.selecting;
  };

  // Ends only the selection it was made for: an answer that comes late leaves the next one alone
  const end = useCallback(() => {
    if (id === undefined || currentRef.current !== id || isMovingRef.current) return;
    isMovingRef.current = true;
    void navigate(-1);
  }, [id, navigate]);

  return { id, start, end };
}
