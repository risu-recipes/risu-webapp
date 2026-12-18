import { describe, expect, it } from "vitest";
import { isCodeComplete } from "./twoFactorCode";

describe("isCodeComplete", () => {
  it("wants six digits from the authenticator app", () => {
    expect(isCodeComplete("482711", false)).toBe(true);
    expect(isCodeComplete("48271", false)).toBe(false);
    expect(isCodeComplete("48271a", false)).toBe(false);
    expect(isCodeComplete("", false)).toBe(false);
  });

  it("takes any text as a backup code", () => {
    expect(isCodeComplete("abcde-fghij", true)).toBe(true);
    expect(isCodeComplete("  ", true)).toBe(false);
  });
});
