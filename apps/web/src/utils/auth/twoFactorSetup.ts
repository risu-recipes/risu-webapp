/** The secret of the `otpauth://` link, for people who cannot scan the QR code */
export function totpSecretOf(totpUri: string): string {
  try {
    return new URL(totpUri).searchParams.get("secret") ?? "";
  } catch {
    return "";
  }
}

/** Easier to type from the screen */
export function groupSecret(secret: string): string {
  return secret.replaceAll(/\s+/g, "").replaceAll(/(.{4})(?=.)/g, "$1 ");
}

export function backupCodesText(codes: string[]): string {
  return `${codes.join("\n")}\n`;
}

export const BACKUP_CODES_FILE = "backup-codes.txt";
