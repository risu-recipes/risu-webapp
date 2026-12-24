import { scopesOfAccess } from "@risu/shared/mcpAccess";
import { describe, expect, it } from "vitest";
import { apiKeyBody, defaultKeyAccess, validateKeyName } from "./apiKeyForm";

describe("defaultKeyAccess", () => {
  it("reads every area but share links and the admin area", () => {
    expect(scopesOfAccess(defaultKeyAccess)).toEqual(["recipes:read", "meal_plan:read", "shopping_list:read", "household:read", "notifications:read", "profile:read"]);
  });
});

describe("validateKeyName", () => {
  it("wants a name of at most 60 characters", () => {
    expect(validateKeyName("  ")).toBe("nameRequired");
    expect(validateKeyName("a".repeat(61))).toBe("nameTooLong");
    expect(validateKeyName(" Home Assistant ")).toBeNull();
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
