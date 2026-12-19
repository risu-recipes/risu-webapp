import { describe, expect, it } from "vitest";
import { accessEndsAt, accessOfScopes, consentInputSchema, defaultAreaAccess, grantUpdateSchema, scopesOfAccess } from "./mcpAccess";

describe("scopesOfAccess", () => {
  it("gives read and write scopes for write, read for read and nothing for off", () => {
    expect(scopesOfAccess({ ...defaultAreaAccess, meal_plan: "off", shopping_list: "off", household: "off", notifications: "off", profile: "off" })).toEqual(["recipes:read", "recipes:write"]);
  });

  it("starts with what an assistant needs and leaves out share links and the admin area", () => {
    const scopes = scopesOfAccess(defaultAreaAccess);
    expect(scopes).toContain("meal_plan:write");
    expect(scopes).toContain("household:read");
    expect(scopes).not.toContain("household:write");
    expect(scopes.some((scope) => scope.startsWith("share_links") || scope.startsWith("admin"))).toBe(false);
  });
});

describe("accessOfScopes", () => {
  it("turns scopes back into levels", () => {
    expect(accessOfScopes(scopesOfAccess(defaultAreaAccess))).toEqual(defaultAreaAccess);
  });

  it("counts a write scope without its read scope as write", () => {
    expect(accessOfScopes(["recipes:write"]).recipes).toBe("write");
  });
});

describe("accessEndsAt", () => {
  it("adds the days, or gives null for never", () => {
    const now = new Date("2026-01-01T00:00:00Z");
    expect(accessEndsAt(30, now)?.toISOString()).toBe("2026-01-31T00:00:00.000Z");
    expect(accessEndsAt(0, now)).toBeNull();
  });
});

describe("consentInputSchema", () => {
  it("takes known scopes and one of the offered durations", () => {
    expect(consentInputSchema.parse({ scopes: ["recipes:read", "recipes:read"], days: 90 })).toEqual({ scopes: ["recipes:read"], days: 90 });
    expect(consentInputSchema.safeParse({ scopes: ["recipes:read"], days: 7 }).success).toBe(false);
    expect(consentInputSchema.safeParse({ scopes: [], days: 30 }).success).toBe(false);
    expect(consentInputSchema.safeParse({ scopes: ["billing:read"], days: 30 }).success).toBe(false);
  });

  it("needs an end for access with admin scopes", () => {
    expect(consentInputSchema.safeParse({ scopes: ["admin:read"], days: 0 }).success).toBe(false);
    expect(consentInputSchema.safeParse({ scopes: ["admin:read"], days: 30 }).success).toBe(true);
    expect(consentInputSchema.safeParse({ scopes: ["recipes:read"], days: 0 }).success).toBe(true);
  });
});

describe("grantUpdateSchema", () => {
  it("may leave the end as it is", () => {
    expect(grantUpdateSchema.parse({ scopes: ["recipes:read"] })).toEqual({ scopes: ["recipes:read"] });
  });
});
