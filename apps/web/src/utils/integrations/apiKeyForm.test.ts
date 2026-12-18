import { describe, expect, it } from "vitest";
import { apiKeyBody, defaultKeyScopes, keyDate, keyResourcesFor, mcpKeyScopes, scopeKey, scopeOf, validateKeyForm } from "./apiKeyForm";

describe("scopeOf", () => {
  it("joins the resource and the access", () => {
    expect(scopeOf("shopping_list", "write")).toBe("shopping_list:write");
  });
});

describe("scopeKey", () => {
  it("swaps the colon for an underscore", () => {
    expect(scopeKey("shopping_list:write")).toBe("shopping_list_write");
  });
});

describe("key scopes", () => {
  it("start with read access only, and MCP gets every tool but the admin ones", () => {
    expect(defaultKeyScopes).toEqual(["recipes:read", "shopping_list:read", "meal_plan:read", "household:read", "profile:read", "notifications:read"]);
    expect(mcpKeyScopes).toHaveLength(12);
    expect(mcpKeyScopes.some((scope) => scope.startsWith("admin:") || scope.startsWith("share_links:"))).toBe(false);
  });

  it("offer the admin area to admins only", () => {
    expect(keyResourcesFor(false)).not.toContain("admin");
    expect(keyResourcesFor(true)).toContain("admin");
  });
});

describe("validateKeyForm", () => {
  it("wants a name and a scope", () => {
    expect(validateKeyForm("  ", ["recipes:read"], 0)).toBe("nameRequired");
    expect(validateKeyForm("a".repeat(61), ["recipes:read"], 0)).toBe("nameTooLong");
    expect(validateKeyForm("Home Assistant", [], 0)).toBe("scopesRequired");
    expect(validateKeyForm("Home Assistant", ["recipes:read"], 0)).toBeNull();
  });

  it("wants an expiry on keys with admin scopes", () => {
    expect(validateKeyForm("Admin", ["recipes:read", "admin:read"], 0)).toBe("expiryRequired");
    expect(validateKeyForm("Admin", ["admin:write"], 30)).toBeNull();
  });
});

describe("keyDate", () => {
  it("writes the local date with leading zeros", () => {
    expect(keyDate(new Date(2026, 0, 5, 23, 30))).toBe("2026-01-05");
  });
});

describe("apiKeyBody", () => {
  const now = new Date("2026-12-16T12:00:00.000Z");

  it("trims the name and leaves the expiry empty for a key that does not expire", () => {
    expect(apiKeyBody(" Home ", ["recipes:read"], 0, now)).toEqual({ name: "Home", scopes: ["recipes:read"], expiresAt: null });
  });

  it("sets the expiry the number of days ahead", () => {
    expect(apiKeyBody("Home", ["recipes:read"], 30, now).expiresAt).toBe("2027-01-15T12:00:00.000Z");
  });
});
