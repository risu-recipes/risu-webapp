import { describe, expect, it } from "bun:test";
import { verifySignature } from "../../test/verifySignature";
import { signPayload } from "./signature";

const body = JSON.stringify({ event: "ping" });

describe("signPayload", () => {
  it("is sha256= and the hex HMAC of timestamp.body", async () => {
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode("secret"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`1700000000.${body}`)));
    expect(signPayload("secret", 1_700_000_000, body)).toBe(`sha256=${[...mac].map((byte) => byte.toString(16).padStart(2, "0")).join("")}`);
  });
});

describe("verifySignature", () => {
  const signature = signPayload("secret", 1000, body);

  it("accepts the right signature close to now", () => {
    expect(verifySignature("secret", 1000, body, signature, 1100)).toBe(true);
  });

  it("rejects a wrong secret, a changed body or timestamp, and old timestamps", () => {
    expect(verifySignature("other", 1000, body, signature, 1100)).toBe(false);
    expect(verifySignature("secret", 1000, `${body} `, signature, 1100)).toBe(false);
    expect(verifySignature("secret", 1001, body, signature, 1100)).toBe(false);
    expect(verifySignature("secret", 1000, body, signature, 1000 + 301)).toBe(false);
    expect(verifySignature("secret", 1000, body, "sha256=short", 1100)).toBe(false);
  });
});
