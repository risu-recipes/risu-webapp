import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { createTestContext } from "../../test/createTestContext";
import { consumeRateLimit, rateLimitWait } from "./rateLimit";

let test: ReturnType<typeof createTestContext>;

beforeEach(() => {
  test = createTestContext();
});

afterEach(() => {
  test.cleanup();
});

const rule = { window: 60, max: 3 };

describe("consumeRateLimit", () => {
  it("allows `max` requests per window and then blocks with the time left", () => {
    const now = 1_000_000;
    for (let index = 0; index < 3; index++) {
      expect(consumeRateLimit(test.ctx.db, "k", rule, now + index * 1000)).toEqual({ allowed: true });
    }
    const blocked = consumeRateLimit(test.ctx.db, "k", rule, now + 10_000);
    expect(blocked).toEqual({ allowed: false, retryAfter: 50 });
  });

  it("lets a client that stays under `max` per window poll forever", () => {
    const now = 1_000_000;
    for (let index = 0; index < 30; index++) {
      expect(consumeRateLimit(test.ctx.db, "k", rule, now + index * 20_000)).toEqual({ allowed: true });
    }
  });

  it("starts a new window once it has passed", () => {
    const now = 1_000_000;
    for (let index = 0; index < 3; index++) {
      consumeRateLimit(test.ctx.db, "k", rule, now);
    }
    expect(consumeRateLimit(test.ctx.db, "k", rule, now + 59_000).allowed).toBe(false);
    expect(consumeRateLimit(test.ctx.db, "k", rule, now + 60_000).allowed).toBe(true);
  });

  it("counts every key on its own", () => {
    for (let index = 0; index < 3; index++) {
      consumeRateLimit(test.ctx.db, "a", rule);
    }
    expect(consumeRateLimit(test.ctx.db, "a", rule).allowed).toBe(false);
    expect(consumeRateLimit(test.ctx.db, "b", rule).allowed).toBe(true);
  });

  it("forgets keys that have been idle for a day", () => {
    const now = 1_000_000_000;
    consumeRateLimit(test.ctx.db, "old", rule, now);
    consumeRateLimit(test.ctx.db, "new", rule, now + 25 * 60 * 60 * 1000);
    expect(test.ctx.db.$client.query("SELECT key FROM rate_limit").all()).toEqual([{ key: "new" }]);
  });
});

describe("rateLimitWait", () => {
  it("says how long a key over `max` has to wait, and nothing while the next request would pass", () => {
    const now = 1_000_000;
    expect(rateLimitWait(test.ctx.db, "k", rule, now)).toBeUndefined();
    for (let index = 0; index < 3; index++) {
      expect(rateLimitWait(test.ctx.db, "k", rule, now)).toBeUndefined();
      consumeRateLimit(test.ctx.db, "k", rule, now);
    }
    expect(rateLimitWait(test.ctx.db, "k", rule, now + 10_000)).toBe(50);
    expect(rateLimitWait(test.ctx.db, "other", rule, now + 10_000)).toBeUndefined();
    expect(rateLimitWait(test.ctx.db, "k", rule, now + 60_000)).toBeUndefined();
  });

  it("counts nothing itself", () => {
    for (let index = 0; index < 10; index++) {
      rateLimitWait(test.ctx.db, "k", rule);
    }
    expect(consumeRateLimit(test.ctx.db, "k", rule)).toEqual({ allowed: true });
    expect(test.ctx.db.$client.query("SELECT count FROM rate_limit").all()).toEqual([{ count: 1 }]);
  });
});
