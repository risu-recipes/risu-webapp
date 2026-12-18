import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { createTestContext } from "../../test/createTestContext";
import { clearPasswordFailures, isPasswordLocked, passwordLockout, recordPasswordFailure } from "./passwordLockout";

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
    recordPasswordFailure(test.ctx.db, email, at);
  }
};

describe("the password lockout", () => {
  it("locks an address after 10 failures within 15 minutes, for 15 minutes from the 10th", () => {
    const start = Date.now();
    fail(passwordLockout.maxFailures - 1, start);
    expect(isPasswordLocked(test.ctx.db, "ada@example.com", start)).toBe(false);
    fail(1, start + 10 * minute);
    expect(isPasswordLocked(test.ctx.db, "ADA@example.com", start + 10 * minute)).toBe(true);
    expect(isPasswordLocked(test.ctx.db, "ada@example.com", start + 24 * minute)).toBe(true);
    expect(isPasswordLocked(test.ctx.db, "ada@example.com", start + 26 * minute)).toBe(false);
  });

  it("starts counting again once 15 minutes have passed", () => {
    const start = Date.now();
    fail(passwordLockout.maxFailures - 1, start);
    fail(1, start + 16 * minute);
    expect(isPasswordLocked(test.ctx.db, "ada@example.com", start + 16 * minute)).toBe(false);
  });

  it("counts each address on its own and forgets them when cleared", () => {
    const start = Date.now();
    fail(passwordLockout.maxFailures, start);
    expect(isPasswordLocked(test.ctx.db, "bob@example.com", start)).toBe(false);
    clearPasswordFailures(test.ctx.db, "ada@example.com");
    expect(isPasswordLocked(test.ctx.db, "ada@example.com", start)).toBe(false);
  });
});
