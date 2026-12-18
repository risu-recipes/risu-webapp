import { describe, expect, it } from "vitest";
import { matchesUsername } from "./confirmUsername";

describe("matchesUsername", () => {
  it("accepts the username in any case and with spaces around it", () => {
    expect(matchesUsername("jan", "jan")).toBe(true);
    expect(matchesUsername("  JaN ", "jan")).toBe(true);
  });

  it("refuses anything else", () => {
    expect(matchesUsername("", "jan")).toBe(false);
    expect(matchesUsername("ja", "jan")).toBe(false);
    expect(matchesUsername("jan2", "jan")).toBe(false);
    expect(matchesUsername("j an", "jan")).toBe(false);
  });

  it("never matches when the username is not known", () => {
    expect(matchesUsername("", "")).toBe(false);
  });
});
