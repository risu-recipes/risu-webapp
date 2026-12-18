import { Buffer } from "node:buffer";
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

/** AES-256 key from the auth secret via HKDF, labelled so other uses of the secret get other keys */
const keyFor = (secret: string) => Buffer.from(hkdfSync("sha256", secret, "", "calendar-feed", 32));

/** AES-256-GCM; the result is base64url of iv (12 bytes), tag (16 bytes) and ciphertext */
export function encryptToken(secret: string, token: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFor(secret), iv);
  const data = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64url");
}

/** The token, or null when it was encrypted under another secret or the value is damaged */
export function decryptToken(secret: string, stored: string): string | null {
  try {
    const raw = Buffer.from(stored, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", keyFor(secret), raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
