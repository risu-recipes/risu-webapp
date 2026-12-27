export const TOTP_LENGTH = 6;

export function isCodeComplete(code: string, isBackup: boolean): boolean {
  const trimmed = code.trim();
  return isBackup ? trimmed.length > 0 : /^\d+$/.test(trimmed) && trimmed.length === TOTP_LENGTH;
}
