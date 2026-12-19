import { useEffect, useRef } from "react";

interface CookKeyHandlers {
  onNext: () => void;
  onPrevious: () => void;
  onClose: () => void;
  /** While a sheet is open over cooking mode, its keys belong to the sheet */
  isPaused?: boolean;
}

export type CookKeyAction = "next" | "previous" | "close";

/** What a key press does in cooking mode; nothing while typing in a field. */
export function getCookKeyAction(
  key: string,
  isEditableTarget: boolean
): CookKeyAction | null {
  if (isEditableTarget) return null;
  if (key === "ArrowRight") return "next";
  if (key === "ArrowLeft") return "previous";
  if (key === "Escape") return "close";
  return null;
}

/** Arrow keys change steps, Escape leaves cooking mode. */
export function useCookKeys(handlers: CookKeyHandlers) {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (handlersRef.current.isPaused) return;
      const target = event.target as HTMLElement;
      const action = getCookKeyAction(
        event.key,
        target.closest("input, textarea, select, [contenteditable]") !== null
      );
      if (action === "next") handlersRef.current.onNext();
      else if (action === "previous") handlersRef.current.onPrevious();
      else if (action === "close") handlersRef.current.onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);
}
