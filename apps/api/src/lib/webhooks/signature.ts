import { createHmac } from "node:crypto";

/** `sha256=<hex>` of HMAC-SHA256 over `<timestamp>.<body>`, keyed with the webhook's secret */
export function signPayload(secret: string, timestamp: number, body: string): string {
  return `sha256=${createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex")}`;
}
