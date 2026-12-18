import { describe, expect, it } from "vitest";
import { shownName } from "./shownName";

const user = { displayName: "Ada L.", name: "Ada", email: "ada@example.com" };

describe("shownName", () => {
  it("prefers the display name", () => {
    expect(shownName(user)).toBe("Ada L.");
  });

  it("falls back to the name, then the email", () => {
    expect(shownName({ ...user, displayName: " " })).toBe("Ada");
    expect(shownName({ ...user, displayName: null, name: "" })).toBe("ada@example.com");
  });
});
