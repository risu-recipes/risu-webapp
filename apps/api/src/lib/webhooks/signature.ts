import { Buffer } from "node:buffer";
import { createHmac, timingSafeEqual } from "node:crypto";
import { webhookToleranceSeconds } from "@risu/shared/webhook";

/** `sha256=<hex>` of HMAC-SHA256 over `<timestamp>.<body>`, keyed with the webhook's secret */
export function signPayload(secret: string, timestamp: number, body: string): string {
  return `sha256=${createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex")}`;
}

/** What a receiver does; here for our own tests and as the reference for the docs */
export function verifySignature(secret: string, timestamp: number, body: string, signature: string, nowSeconds = Math.floor(Date.now() / 1000)): boolean {
  if (Math.abs(nowSeconds - timestamp) > webhookToleranceSeconds) {
    return false;
  }
  const expected = Buffer.from(signPayload(secret, timestamp, body));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
