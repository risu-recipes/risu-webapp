import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { createTestContext } from "../../../test/createTestContext";
import { clearPasswordFailures, passwordLockedFor, passwordLockout, takePasswordAttempt } from "./passwordLockout";

let test: ReturnType<typeof createTestContext>;

beforeEach(() => {
  test = createTestContext();
});

afterEach(() => {
  test.cleanup();
});

const minute = 60 * 1000;
const fail = (times: number, at: number, email = "ada@example.com") => {
  for (let index = 0; index < times; index++) {
    takePasswordAttempt(test.ctx.db, email, at);
  }
};

describe("the password lockout", () => {
  it("does not hold on to a lock from a clock that was wrong", () => {
    const now = Date.now();
    fail(passwordLockout.maxFailures, now + 365 * 24 * 60 * minute);
    expect(passwordLockedFor(test.ctx.db, "ada@example.com", now)).toBe(0);
    expect(takePasswordAttempt(test.ctx.db, "ada@example.com", now)).toEqual({ retryAfter: 0, isLast: false });
  });

  it("locks an address after 10 failures within 15 minutes, for 15 minutes from the 10th", () => {
    const start = Date.now();
    fail(passwordLockout.maxFailures - 1, start);
    expect(passwordLockedFor(test.ctx.db, "ada@example.com", start)).toBe(0);
    fail(1, start + 10 * minute);
    expect(passwordLockedFor(test.ctx.db, "ADA@example.com", start + 10 * minute)).toBeGreaterThan(0);
    expect(passwordLockedFor(test.ctx.db, "ada@example.com", start + 24 * minute)).toBeGreaterThan(0);
    expect(passwordLockedFor(test.ctx.db, "ada@example.com", start + 26 * minute)).toBe(0);
  });

  it("starts counting again once 15 minutes have passed", () => {
    const start = Date.now();
    fail(passwordLockout.maxFailures - 1, start);
    fail(1, start + 16 * minute);
    expect(passwordLockedFor(test.ctx.db, "ada@example.com", start + 16 * minute)).toBe(0);
  });

  it("counts each address on its own and forgets them when cleared", () => {
    const start = Date.now();
    fail(passwordLockout.maxFailures, start);
    expect(passwordLockedFor(test.ctx.db, "bob@example.com", start)).toBe(0);
    clearPasswordFailures(test.ctx.db, "ada@example.com");
    expect(passwordLockedFor(test.ctx.db, "ada@example.com", start)).toBe(0);
  });
});
