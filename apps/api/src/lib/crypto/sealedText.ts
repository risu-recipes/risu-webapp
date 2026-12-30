import { Buffer } from "node:buffer";
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

/** Each purpose has its own key, so nothing sealed for one opens for another. Changing a value here loses what is stored */
export type SealPurpose = "calendar-feed" | "ai-key";

const keyFor = (secret: string, purpose: SealPurpose) => Buffer.from(hkdfSync("sha256", secret, "", purpose, 32));

/** base64url of iv (12 bytes), tag (16) and ciphertext */
export function seal(secret: string, purpose: SealPurpose, text: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFor(secret, purpose), iv);
  const data = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64url");
}

/** Null if damaged, sealed for something else or under another secret */
export function unseal(secret: string, purpose: SealPurpose, sealed: string): string | null {
  try {
    const raw = Buffer.from(sealed, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", keyFor(secret, purpose), raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
