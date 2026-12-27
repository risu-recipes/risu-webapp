import { createHash, randomBytes } from "node:crypto";

/** For invites, API keys, share links and OAuth: 256 random bits, URL safe */
export function newToken(): string {
  return randomBytes(32).toString("base64url");
}

/** A plain hash is enough: 256 random bits cannot be brute-forced */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
