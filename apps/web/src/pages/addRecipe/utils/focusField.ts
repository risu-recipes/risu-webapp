/** Focuses the input the selector finds in `root`, with its text selected to be typed over */
export function focusField(root: HTMLElement | null, selector: string): void {
  const input = root?.querySelector<HTMLInputElement>(selector);
  input?.focus();
  input?.select();
}
