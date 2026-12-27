import { toast } from "@heroui/react";

/** For plain http, where `navigator.clipboard` does not exist */
function copyWithTextarea(text: string): boolean {
  const field = document.createElement("textarea");
  field.value = text;
  field.setAttribute("readonly", "");
  field.setAttribute("aria-hidden", "true");
  // Off screen but still selectable; 16px keeps iOS from zooming in
  field.style.cssText = "position:fixed;top:0;left:-9999px;opacity:0;font-size:16px";
  const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  document.body.append(field);
  try {
    field.select();
    field.setSelectionRange(0, text.length);
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    field.remove();
    previousFocus?.focus();
  }
}

async function writeToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Refused (permissions, not focused): try the textarea next
  }
  return copyWithTextarea(text);
}

export async function copyText(text: string, messages: { success: string; failure: string }): Promise<boolean> {
  const isCopied = await writeToClipboard(text);
  if (isCopied) toast.success(messages.success);
  else toast.danger(messages.failure);
  return isCopied;
}

/** Null when empty, refused, or unreadable (plain http) */
export async function readClipboard(): Promise<string | null> {
  try {
    return (await navigator.clipboard.readText()).trim() || null;
  } catch {
    return null;
  }
}
