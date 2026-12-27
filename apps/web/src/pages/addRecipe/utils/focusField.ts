export function focusField(root: HTMLElement | null, selector: string): void {
  const input = root?.querySelector<HTMLInputElement>(selector);
  input?.focus();
  input?.select();
}
