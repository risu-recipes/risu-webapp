import type { KeyboardEvent } from "react";
import { useEffect, useRef, useState } from "react";

/**
 * Moves on after an option of a combo box was picked: call `picked` in its `onSelectionChange` and put `inputProps` on
 * its `ComboInput`. `onPicked` runs in an effect, which is still part of the tap or key press (so a phone keeps its
 * keyboard open), but after react-aria is done with the option: it tells the focused field of a blur that never
 * happened, and a field focused before that would not open its own list. Tab goes on by itself, so a pick with it does not.
 */
export function useAfterPick(onPicked: (() => void) | undefined) {
  const [picks, setPicks] = useState(0);
  const isTabRef = useRef(false);
  const latestRef = useRef(onPicked);

  useEffect(() => {
    latestRef.current = onPicked;
  });
  useEffect(() => {
    if (picks > 0) latestRef.current?.();
  }, [picks]);

  return {
    picked: () => {
      if (!isTabRef.current) setPicks((count) => count + 1);
    },
    inputProps: {
      onFocus: () => {
        isTabRef.current = false;
      },
      onKeyDownCapture: (e: KeyboardEvent) => {
        isTabRef.current = e.key === "Tab";
      },
    },
  };
}
