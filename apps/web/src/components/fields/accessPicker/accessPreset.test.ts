import { defaultAreaAccess } from "@risu/shared/mcpAccess";
import { describe, expect, it } from "vitest";
import { presetOf, withPreset } from "./accessPreset";

describe("access presets", () => {
  it("gives every area the same level and names it again", () => {
    expect(presetOf(defaultAreaAccess)).toBe("custom");
    const read = withPreset(defaultAreaAccess, "read");
    expect(read).toMatchObject({ recipes: "read", meal_plan: "read", share_links: "read" });
    expect(presetOf(read)).toBe("read");
    expect(presetOf(withPreset(defaultAreaAccess, "write"))).toBe("write");
    expect(presetOf({ ...read, recipes: "off" })).toBe("custom");
  });

  it("never gives or takes the admin area", () => {
    expect(withPreset(defaultAreaAccess, "write").admin).toBe("off");
    expect(withPreset({ ...defaultAreaAccess, admin: "read" }, "write").admin).toBe("read");
    expect(presetOf({ ...withPreset(defaultAreaAccess, "write"), admin: "read" })).toBe("write");
  });
});
