import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { createTestContext } from "../../test/createTestContext";
import { seedOnce } from "./seedOnce";

let test: ReturnType<typeof createTestContext>;

beforeEach(() => {
  test = createTestContext();
});

afterEach(() => {
  test.cleanup();
});

const marked = () => test.ctx.db.$client.query("SELECT value FROM instance_settings WHERE key = 'testSeeded'").get();

describe("seedOnce", () => {
  it("seeds once and leaves the mark", () => {
    let runs = 0;
    seedOnce(test.ctx.db, "testSeeded", () => true, () => runs++);
    seedOnce(test.ctx.db, "testSeeded", () => true, () => runs++);
    expect(runs).toBe(1);
    expect(marked()).toEqual({ value: "true" });
  });

  it("leaves no mark when the seed fails, so the next start tries again", () => {
    expect(() =>
      seedOnce(test.ctx.db, "testSeeded", () => true, () => {
        throw new Error("disk full");
      })
    ).toThrow("disk full");
    expect(marked()).toBeNull();

    let runs = 0;
    seedOnce(test.ctx.db, "testSeeded", () => true, () => runs++);
    expect(runs).toBe(1);
  });
});
