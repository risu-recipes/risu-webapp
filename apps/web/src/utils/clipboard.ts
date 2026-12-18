import { toast } from "@heroui/react";

/** Copies the text and tells the person how it went; resolves with whether it worked */
export async function copyText(text: string, messages: { success: string; failure: string }): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(messages.success);
    return true;
  } catch {
    toast.danger(messages.failure);
    return false;
  }
}
