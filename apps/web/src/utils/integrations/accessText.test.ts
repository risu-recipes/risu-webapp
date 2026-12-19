import { describe, expect, it } from "vitest";
import { grantedAreas, initialOf } from "./accessText";

describe("access text", () => {
  it("lists only the areas with access, in screen order", () => {
    expect(grantedAreas(["profile:read", "recipes:read", "recipes:write", "admin:read"])).toEqual([
      { area: "recipes", level: "write" },
      { area: "profile", level: "read" },
      { area: "admin", level: "read" },
    ]);
    expect(grantedAreas([])).toEqual([]);
  });

  it("makes a tile letter from the app's name", () => {
    expect(initialOf(" claude")).toBe("C");
    expect(initialOf("")).toBe("?");
  });
});
