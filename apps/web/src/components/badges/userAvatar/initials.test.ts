import { describe, expect, it } from "vitest";
import { initialsOf } from "./initials";

describe("initialsOf", () => {
  it("takes the first and last word", () => {
    expect(initialsOf("Ada Lovelace")).toBe("AL");
    expect(initialsOf("Jean Claude Van Damme")).toBe("JD");
  });

  it("takes two letters of a single word", () => {
    expect(initialsOf("ada")).toBe("AD");
    expect(initialsOf("x")).toBe("X");
  });

  it("is empty without a name", () => {
    expect(initialsOf("  ")).toBe("");
  });
});
