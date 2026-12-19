import type { RefObject } from "react";
import { useEffect } from "react";

/**
 * Takes the focus away from a field inside `ref` as soon as the page is dragged, which closes the
 * phone's keyboard, so the list under a search can be scrolled freely. Only a touch drag counts: the
 * scroll a phone does by itself to show a focused field must not close the keyboard it just opened.
 */
export function useBlurOnScroll(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const onTouchMove = (event: TouchEvent) => {
      const focused = document.activeElement;
      if (!(focused instanceof HTMLElement) || !ref.current?.contains(focused)) return;
      // Dragging inside the field itself (moving the caret, selecting text) keeps it
      if (event.target instanceof Node && focused.contains(event.target)) return;
      focused.blur();
    };
    document.addEventListener("touchmove", onTouchMove, { passive: true });
    return () => document.removeEventListener("touchmove", onTouchMove);
  }, [ref]);
}
