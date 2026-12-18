import { describe, expect, it } from "bun:test";
import { escapeLike } from "./escapeLike";

describe("escapeLike", () => {
  it("escapes the wildcards and the escape character", () => {
    expect(escapeLike("a_b%c\\d")).toBe("a\\_b\\%c\\\\d");
    expect(escapeLike("plain")).toBe("plain");
  });
});
