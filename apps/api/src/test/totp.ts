import { Buffer } from "node:buffer";
import { createHmac } from "node:crypto";

const base32Alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32Decode(text: string): Buffer {
  let bits = "";
  for (const char of text.replaceAll("=", "").toUpperCase()) {
    bits += base32Alphabet.indexOf(char).toString(2).padStart(5, "0");
  }
  const bytes: number[] = [];
  for (let index = 0; index + 8 <= bits.length; index += 8) {
    bytes.push(Number.parseInt(bits.slice(index, index + 8), 2));
  }
  return Buffer.from(bytes);
}

/** The shared secret (base32) of an `otpauth://` URI */
export function secretOfUri(uri: string): string {
  return new URL(uri).searchParams.get("secret")!;
}

/** The 6-digit TOTP code (RFC 6238, SHA-1, 30 seconds) an authenticator app shows for the secret at `at` */
export function totpCode(secret: string, at = Date.now()): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 30_000)));
  const hash = createHmac("sha1", base32Decode(secret)).update(counter).digest();
  const offset = hash[hash.length - 1]! & 0x0F;
  const binary = hash.readUInt32BE(offset) & 0x7FFFFFFF;
  return String(binary % 1_000_000).padStart(6, "0");
}

/** A code that is wrong now, and one period before and after (the server accepts those too) */
export function wrongCode(secret: string): string {
  const valid = new Set([-30_000, 0, 30_000].map((shift) => totpCode(secret, Date.now() + shift)));
  return ["000000", "111111", "222222"].find((candidate) => !valid.has(candidate))!;
}
