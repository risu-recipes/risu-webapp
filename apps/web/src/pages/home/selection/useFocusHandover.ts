import { useEffect, useRef } from "react";

const checkMs = 50;
/** Long enough for a sheet to close, which holds the focus until it is gone */
const waitMs = 1000;

const isFocusLost = () => document.activeElement === null || document.activeElement === document.body;

/**
 * The buttons that start and stop selecting take each other's place, so the focus would be lost with the one that was
 * pressed. Gives it to the one that is there now, unless it is somewhere else by then.
 */
export function useFocusHandover(isSelecting: boolean) {
  const startRef = useRef<HTMLButtonElement>(null);
  const stopRef = useRef<HTMLButtonElement>(null);
  const seenRef = useRef(isSelecting);
  useEffect(() => {
    if (seenRef.current === isSelecting) return;
    seenRef.current = isSelecting;
    const started = Date.now();
    const handOver = () => {
      if (isFocusLost()) (isSelecting ? stopRef : startRef).current?.focus({ preventScroll: true });
      if (!isFocusLost() && !document.activeElement?.closest("[role=dialog], [role=alertdialog]")) window.clearInterval(timer);
      if (Date.now() - started > waitMs) window.clearInterval(timer);
    };
    const timer = window.setInterval(handOver, checkMs);
    handOver();
    return () => window.clearInterval(timer);
  }, [isSelecting]);
  return { startRef, stopRef };
}
