/**
 * Leaves the field being typed in, as tapping elsewhere would: a number field hands over what was typed only then. A swipe
 * or Escape takes the dialog away without leaving the field.
 */
export function commitFocusedField(overlay: Element | null): void {
  const focused = document.activeElement;
  if (focused instanceof HTMLElement && focused.matches("input, textarea") && overlay?.contains(focused)) focused.blur();
}

/** Puts a sheet back that was dragged down to close it but stays open; HeroUI leaves it where the finger let go */
export function resetDrag(overlay: Element | null): void {
  const sheet = overlay?.querySelector<HTMLElement>("[data-slot=\"drawer-dialog\"]");
  if (sheet) sheet.style.transform = "";
}
