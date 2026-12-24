import { createHash, randomBytes } from "node:crypto";

/** A new secret to hand out (invites, API keys, share links, OAuth): 256 random bits that fit in a URL */
export function newToken(): string {
  return randomBytes(32).toString("base64url");
}

/** What is stored of a token. A plain hash is enough: with 256 random bits there is nothing to brute-force */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
