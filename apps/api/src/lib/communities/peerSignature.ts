import type { PeerKeys } from "./peerKeys";
import { createHash } from "node:crypto";
import { isSignedBy, signText } from "./peerKeys";

/** Allows clock skew and transit time */
export const maxRequestAgeMs = 5 * 60 * 1000;

export interface SignedParts {
  method: string;
  /** Target server: a member must not be able to replay it to another one */
  origin: string;
  /** With the query */
  path: string;
  communityId: string;
  body: string;
}

const headerNames = { key: "risu-key", community: "risu-community", time: "risu-time", signature: "risu-signature", answer: "risu-answer" } as const;

function textOf(parts: SignedParts, time: string): string {
  const bodyHash = createHash("sha256").update(parts.body).digest("base64url");
  return ["risu-peer-1", parts.method.toUpperCase(), parts.origin, parts.path, parts.communityId, time, bodyHash].join("\n");
}

export function signedHeaders(keys: PeerKeys, parts: SignedParts, now = new Date()): Record<string, string> {
  const time = String(now.getTime());
  return {
    [headerNames.key]: keys.publicKey,
    [headerNames.community]: parts.communityId,
    [headerNames.time]: time,
    [headerNames.signature]: signText(keys.privateKey, textOf(parts, time)),
  };
}

interface RequestSignature {
  key: string;
  communityId: string;
  time: string;
  signature: string;
}

/** Unverified; null if incomplete or too old, so the body need not be read */
export function signatureHeaders(headers: { get: (name: string) => string | null }, now = new Date()): RequestSignature | null {
  const key = headers.get(headerNames.key);
  const communityId = headers.get(headerNames.community);
  const time = headers.get(headerNames.time);
  const signature = headers.get(headerNames.signature);
  if (!key || !communityId || !time || !signature || !/^\d{1,16}$/.test(time) || Math.abs(now.getTime() - Number(time)) > maxRequestAgeMs) {
    return null;
  }
  return { key, communityId, time, signature };
}

/** null if invalid or too old; membership is for the caller */
export function readSignature(headers: Parameters<typeof signatureHeaders>[0], parts: Omit<SignedParts, "communityId">, now = new Date()): Pick<RequestSignature, "key" | "communityId"> | null {
  const given = signatureHeaders(headers, now);
  return given && isSignedBy(given.key, textOf({ ...parts, communityId: given.communityId }, given.time), given.signature) ? { key: given.key, communityId: given.communityId } : null;
}

const answerText = (requestSignature: string) => `risu-answer-1\n${requestSignature}`;

/**
 * Proves who answered: a member list can name any address, only the key holder can sign, and requests are signed
 * for their destination
 */
export function answerHeader(keys: PeerKeys, request: Headers): [name: string, value: string] {
  return [headerNames.answer, signText(keys.privateKey, answerText(request.get(headerNames.signature) ?? ""))];
}

export function isAnswerOf(key: string, request: Record<string, string>, answer: Headers): boolean {
  return isSignedBy(key, answerText(request[headerNames.signature] ?? ""), answer.get(headerNames.answer) ?? "");
}
