import { toast } from "@heroui/react";

/** The old way, for pages opened over plain http (where `navigator.clipboard` does not exist) */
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

/** Puts the text on the clipboard; resolves with whether it worked */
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

/** Copies the text and tells the person how it went; resolves with whether it worked */
export async function copyText(text: string, messages: { success: string; failure: string }): Promise<boolean> {
  const isCopied = await writeToClipboard(text);
  if (isCopied) toast.success(messages.success);
  else toast.danger(messages.failure);
  return isCopied;
}

/** The text on the clipboard; null when it is empty, refused, or cannot be read here (over plain http) */
export async function readClipboard(): Promise<string | null> {
  try {
    return (await navigator.clipboard.readText()).trim() || null;
  } catch {
    return null;
  }
}
