import { useEffect, useRef } from "react";

/**
 * Saving locks the form, which takes the focus away. After a failed save it goes to the button with the ref,
 * unless something else has it.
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
