import { useEffect, useRef } from "react";

/**
 * The form is locked while it is saved, which takes the focus away from a field someone pressed Enter in. When it is
 * unlocked again (the save failed) and nothing else has the focus, it goes to the button the ref is on.
 */
export function useFocusAfterSaving(isSaving: boolean) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const wasSavingRef = useRef(false);
  useEffect(() => {
    if (wasSavingRef.current && !isSaving && document.activeElement === document.body) buttonRef.current?.focus();
    wasSavingRef.current = isSaving;
  }, [isSaving]);
  return buttonRef;
}
