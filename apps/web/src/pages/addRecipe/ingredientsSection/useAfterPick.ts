import type { KeyboardEvent } from "react";
import { useEffect, useRef, useState } from "react";

/**
 * `onPicked` runs in an effect: still part of the tap or key press, so a phone keeps its keyboard, but after
 * react-aria, which reports a false blur to the focused field. A pick with Tab moves on by itself.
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
