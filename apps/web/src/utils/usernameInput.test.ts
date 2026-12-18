import { describe, expect, it } from "vitest";
import { isWorthChecking, usernameFormError } from "./usernameInput";

describe("usernameFormError", () => {
  it("names what is wrong, after trimming and lower-casing", () => {
    expect(usernameFormError("  ")).toBe("required");
    expect(usernameFormError("ab")).toBe("tooShort");
    expect(usernameFormError("a".repeat(31))).toBe("tooLong");
    expect(usernameFormError("anna weber")).toBe("invalid");
    expect(usernameFormError("Settings")).toBe("reserved");
    expect(usernameFormError(" Anna ")).toBe("");
  });
});

describe("isWorthChecking", () => {
  it("asks the server only about valid names that are not the own one", () => {
    expect(isWorthChecking("anna")).toBe(true);
    expect(isWorthChecking("anna", "anna")).toBe(false);
    expect(isWorthChecking("ab")).toBe(false);
    expect(isWorthChecking("admin")).toBe(false);
  });
});
