import { useEffect, useState } from "react";

/**
 * The value, but only once it has stayed the same for `delayMs` (for search fields that load as you type).
 * A value `settlesAtOnce` accepts (a cleared search) is taken right away.
 */
export function useDebouncedValue<T>(value: T, delayMs = 300, settlesAtOnce?: (value: T) => boolean): T {
  const [debounced, setDebounced] = useState(value);
  const isImmediate = settlesAtOnce?.(value) ?? false;
  // Stored too, so text typed right after clearing does not fall back to the value before the clear
  if (isImmediate && !Object.is(debounced, value)) setDebounced(value);
  useEffect(() => {
    if (isImmediate) return;
    const timer = setTimeout(setDebounced, delayMs, value);
    return () => clearTimeout(timer);
  }, [value, delayMs, isImmediate]);
  return isImmediate ? value : debounced;
}
