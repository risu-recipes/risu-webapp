/** The secret of the `otpauth://` link, for people who cannot scan the QR code */
export function totpSecretOf(totpUri: string): string {
  try {
    return new URL(totpUri).searchParams.get("secret") ?? "";
  } catch {
    return "";
  }
}

/** The secret in groups of four, easier to type from the screen: "JBSW Y3DP" */
export function groupSecret(secret: string): string {
  return secret.replaceAll(/\s+/g, "").replaceAll(/(.{4})(?=.)/g, "$1 ");
}

/** One code per line, for the copy button and the downloaded file */
export function backupCodesText(codes: string[]): string {
  return `${codes.join("\n")}\n`;
}

export const BACKUP_CODES_FILE = "backup-codes.txt";
