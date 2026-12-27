import type { RefObject } from "react";
import { useEffect } from "react";

/**
 * A touch drag blurs the field, which closes the phone keyboard. Scroll events do not count: a phone scrolls by
 * itself to show a focused field.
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
