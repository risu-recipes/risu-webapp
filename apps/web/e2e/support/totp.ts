import { Buffer } from "node:buffer";
import { createHmac } from "node:crypto";

const base32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function decodeBase32(text: string): Buffer {
  let bits = "";
  for (const char of text.replace(/=+$/, "").toUpperCase()) {
    bits += base32.indexOf(char).toString(2).padStart(5, "0");
  }
  const bytes = bits.match(/.{8}/g) ?? [];
  return Buffer.from(bytes.map((byte) => Number.parseInt(byte, 2)));
}

/** The secret of the `otpauth://` link the server hands out when 2FA is set up */
export function secretOf(totpUri: string): string {
  const secret = new URL(totpUri).searchParams.get("secret");
  if (!secret) throw new Error("The authenticator link has no secret");
  return secret;
}

/** The 6-digit code of an authenticator app (RFC 6238: SHA-1, 30 second steps) at a point in time */
export function totpCode(secret: string, at = Date.now()): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 1000 / 30)));
  const hash = createHmac("sha1", decodeBase32(secret)).update(counter).digest();
  const offset = hash[hash.length - 1] & 0x0F;
  const value = hash.readUInt32BE(offset) & 0x7FFFFFFF;
  return String(value % 1_000_000).padStart(6, "0");
}
