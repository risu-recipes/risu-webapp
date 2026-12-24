import { Buffer } from "node:buffer";
import { timingSafeEqual } from "node:crypto";
import { webhookToleranceSeconds } from "@risu/shared/webhook";
import { signPayload } from "../lib/webhooks/signature";

/** What a receiver does; the reference for the docs */
export function verifySignature(secret: string, timestamp: number, body: string, signature: string, nowSeconds = Math.floor(Date.now() / 1000)): boolean {
  if (Math.abs(nowSeconds - timestamp) > webhookToleranceSeconds) {
    return false;
  }
  const expected = Buffer.from(signPayload(secret, timestamp, body));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
