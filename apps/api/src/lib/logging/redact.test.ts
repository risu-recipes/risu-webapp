import { describe, expect, it } from "bun:test";
import { createMemoryLogger } from "../../test/memoryLogger";
import { isSecretField, redacted, redactFields } from "./redact";

describe("isSecretField", () => {
  it.each([
    "password",
    "currentPassword",
    "new_password",
    "token",
    "accessToken",
    "x-auth-token",
    "secret",
    "clientSecret",
    "key",
    "apiKey",
    "api_key",
    "privateKey",
    "authorization",
    "Authorization",
    "cookie",
    "set-cookie",
    "Cookie",
    "credentials",
    "signature",
    "otp",
    "totpCode",
    "backupCodes",
    "body",
    "html",
    "payload",
    "content",
    "recipeContent",
    "email",
    "userEmail",
  ])("hides %s", (name) => {
    expect(isSecretField(name)).toBe(true);
  });

  it.each(["userId", "username", "keyId", "status", "webhookId", "durationMs", "area", "footprint", "emailStatus", "filled", "reason", "code"])("keeps %s", (name) => {
    expect(isSecretField(name)).toBe(false);
  });
});

describe("redactFields", () => {
  it("replaces secret values at any depth, in lists too, and keeps the rest", () => {
    const fields = redactFields({
      userId: "u1",
      password: "hunter2",
      request: { headers: { "authorization": "Bearer risu_abc", "cookie": "session=xyz", "user-agent": "curl" } },
      attempts: [{ token: "t1", status: 500 }],
    });
    expect(fields).toEqual({
      userId: "u1",
      password: redacted,
      request: { headers: { "authorization": redacted, "cookie": redacted, "user-agent": "curl" } },
      attempts: [{ token: redacted, status: 500 }],
    });
    expect(JSON.stringify(fields)).not.toMatch(/hunter2|risu_abc|xyz|t1/);
  });

  it("turns errors into name, message and stack, and dates into ISO strings", () => {
    const fields = redactFields({ error: new TypeError("boom"), at: new Date("2026-12-18T09:00:00Z") });
    expect(fields.error).toMatchObject({ name: "TypeError", message: "boom" });
    expect((fields.error as { stack: string }).stack).toContain("boom");
    expect(fields.at).toBe("2026-12-18T09:00:00.000Z");
  });

  it("cuts long strings, long lists and deep nesting", () => {
    const deep = { a: { b: { c: { d: { e: { f: 1 } } } } } };
    const fields = redactFields({ text: "x".repeat(5000), list: Array.from({ length: 80 }, (_, index) => index), deep });
    expect((fields.text as string).length).toBeLessThan(2100);
    expect(fields.list).toHaveLength(50);
    expect(JSON.stringify(fields.deep)).toContain("[nested]");
  });

  it("drops functions and leaves an empty object for no fields", () => {
    expect(redactFields({ run: () => 1, ok: true })).toEqual({ ok: true });
    expect(redactFields(undefined)).toEqual({});
  });
});

describe("the logger never writes a secret", () => {
  it("redacts before printing and before storing", () => {
    const printed: string[] = [];
    const logger = createMemoryLogger();
    const lines = { print: (line: string) => printed.push(line) };
    logger.addSink((record) => lines.print(JSON.stringify(record)));
    logger.warn("auth", "Sign-in failed", { username: "ann", password: "hunter2", headers: { cookie: "better-auth.session_token=abc" }, apiKey: "risu_123" });
    const stored = JSON.stringify(logger.records);
    for (const text of [stored, ...printed]) {
      expect(text).toContain("ann");
      expect(text).not.toContain("hunter2");
      expect(text).not.toContain("session_token=abc");
      expect(text).not.toContain("risu_123");
    }
  });
});
