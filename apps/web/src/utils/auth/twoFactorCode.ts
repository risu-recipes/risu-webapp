export const TOTP_LENGTH = 6;

/** Whether the entered code can be sent: six digits from the app, or any text for a backup code */
export function isCodeComplete(code: string, isBackup: boolean): boolean {
  const trimmed = code.trim();
  return isBackup ? trimmed.length > 0 : /^\d+$/.test(trimmed) && trimmed.length === TOTP_LENGTH;
}
