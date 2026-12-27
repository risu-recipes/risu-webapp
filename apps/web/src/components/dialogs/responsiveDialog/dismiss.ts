/** Blur first: a number field only hands over its value then, and swipe or Escape do not blur */
export function commitFocusedField(overlay: Element | null): void {
  const focused = document.activeElement;
  if (focused instanceof HTMLElement && focused.matches("input, textarea") && overlay?.contains(focused)) focused.blur();
}

/** HeroUI leaves a dragged sheet where the finger let go if it stays open */
export function resetDrag(overlay: Element | null): void {
  const sheet = overlay?.querySelector<HTMLElement>("[data-slot=\"drawer-dialog\"]");
  if (sheet) sheet.style.transform = "";
}
