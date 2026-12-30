import { Buffer } from "node:buffer";
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

/** Each purpose has a key of its own, made from the auth secret. Do not rename one: stored values need it */
export type EncryptionPurpose = "calendar-feed" | "source-api-key" | "ai-key";

const keyFor = (secret: string, purpose: EncryptionPurpose) => Buffer.from(hkdfSync("sha256", secret, "", purpose, 32));

/** base64url of iv (12 bytes), tag (16) and ciphertext */
export function encrypt(secret: string, purpose: EncryptionPurpose, text: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFor(secret, purpose), iv);
  const data = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64url");
}

/** Null if damaged or under another secret */
export function decrypt(secret: string, purpose: EncryptionPurpose, stored: string): string | null {
  try {
    const raw = Buffer.from(stored, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", keyFor(secret, purpose), raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
