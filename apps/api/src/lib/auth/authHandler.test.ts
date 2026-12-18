import { describe, expect, it } from "bun:test";
import { withRetryAfter } from "./authHandler";

describe("withRetryAfter", () => {
  it("turns Better Auth's X-Retry-After into Retry-After and puts the wait in the body", async () => {
    const response = await withRetryAfter(new Response(JSON.stringify({ message: "Too many requests." }), { status: 429, headers: { "X-Retry-After": "42", "Content-Type": "application/json" } }));
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("42");
    expect(await response.json()).toEqual({ message: "Too many requests.", retryAfter: 42 });
  });

  it("keeps a Retry-After that is already there", async () => {
    const response = await withRetryAfter(new Response(JSON.stringify({ code: "PASSWORD_LOCKED" }), { status: 429, headers: { "Retry-After": "600" } }));
    expect(response.headers.get("retry-after")).toBe("600");
    expect(await response.json()).toEqual({ code: "PASSWORD_LOCKED", retryAfter: 600 });
  });

  it("leaves other answers and a 429 without a wait as they are", async () => {
    const ok = new Response("{}", { status: 200 });
    expect(await withRetryAfter(ok)).toBe(ok);
    const bare = new Response("{}", { status: 429 });
    expect(await withRetryAfter(bare)).toBe(bare);
  });
});
