import { useCallback, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router";
import { newSelectingState, selectionIdOf } from "@/utils/selectingState";

/** Selecting is its own history entry; a reload keeps it with nothing selected */
export function useSelectingEntry(isEnabled: boolean) {
  const { pathname, search, state, key } = useLocation();
  const navigate = useNavigate();
  const id = isEnabled ? selectionIdOf(state) : undefined;
  // Current value: the page may differ by the time a request is answered
  const currentRef = useRef(id);
  /** A second press before the page followed would go two entries back */
  const isMovingRef = useRef(false);
  useEffect(() => {
    currentRef.current = id;
    isMovingRef.current = false;
    return () => {
      currentRef.current = undefined;
    };
  }, [id, key]);

  /** undefined when a selection is on already */
  const start = (): string | undefined => {
    if (currentRef.current !== undefined || isMovingRef.current) return undefined;
    isMovingRef.current = true;
    const next = newSelectingState();
    void navigate({ pathname, search }, { state: next });
    return next.selecting;
  };

  // A late answer must not end a newer selection
  const end = useCallback(() => {
    if (id === undefined || currentRef.current !== id || isMovingRef.current) return;
    isMovingRef.current = true;
    void navigate(-1);
  }, [id, navigate]);

  return { id, start, end };
}
