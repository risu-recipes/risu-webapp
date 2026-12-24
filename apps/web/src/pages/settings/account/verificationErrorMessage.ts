import { i18n } from "@/i18n/i18n";

/** For the code Better Auth puts in `?error=` when the link that verifies the email address did not work */
export function verificationErrorMessage(code: string): string {
  return i18n.t(code === "TOKEN_EXPIRED" ? "settings:security.verificationExpired" : "settings:security.verificationInvalid");
}
