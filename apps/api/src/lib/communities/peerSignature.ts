import type { PeerKeys } from "./peerKeys";
import { createHash } from "node:crypto";
import { isSignedBy, signText } from "./peerKeys";

/** Clocks of two servers differ a little, and a request takes a moment */
export const maxRequestAgeMs = 5 * 60 * 1000;

export interface SignedParts {
  method: string;
  /** Of the server it is sent to: a member must not be able to send a request it received on to another one */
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

/** What the headers say, not checked yet; null when something is missing or the request is too old, so there is no need to read its body */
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

/** Who signed the request and for which community; null when it is not signed right or too old. Whether they are a member is for the caller */
export function readSignature(headers: Parameters<typeof signatureHeaders>[0], parts: Omit<SignedParts, "communityId">, now = new Date()): Pick<RequestSignature, "key" | "communityId"> | null {
  const given = signatureHeaders(headers, now);
  return given && isSignedBy(given.key, textOf({ ...parts, communityId: given.communityId }, given.time), given.signature) ? { key: given.key, communityId: given.communityId } : null;
}

const answerText = (requestSignature: string) => `risu-answer-1\n${requestSignature}`;

/**
 * Goes with the answer to a signed request and proves who gave it. A member list can name any address for a server, and
 * only the one with its key can sign this. Whoever answers at a wrong address cannot get it from the real one either: the
 * request is signed for the address it was sent to.
 */
export function answerHeader(keys: PeerKeys, request: Headers): [name: string, value: string] {
  return [headerNames.answer, signText(keys.privateKey, answerText(request.get(headerNames.signature) ?? ""))];
}

/** Whether the server with this key gave the answer to the request with these headers */
export function isAnswerOf(key: string, request: Record<string, string>, answer: Headers): boolean {
  return isSignedBy(key, answerText(request[headerNames.signature] ?? ""), answer.get(headerNames.answer) ?? "");
}
