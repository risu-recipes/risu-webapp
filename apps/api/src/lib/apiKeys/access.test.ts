import { describe, expect, it } from "bun:test";
import { createApp } from "../../app";
import { createTestContext } from "../../test/createTestContext";
import { keyAccessFor } from "./access";

describe("keyAccessFor", () => {
  it("counts the rule preview as a read, since it changes nothing", () => {
    expect(keyAccessFor("POST", "/api/v1/meal-plan/rules/preview")).toEqual({ allowed: true, scope: "meal_plan:read" });
    expect(keyAccessFor("POST", "/api/v1/meal-plan/rules")).toEqual({ allowed: true, scope: "meal_plan:write" });
  });

  it("counts reading many recipes as a read, and changing them as a write", () => {
    expect(keyAccessFor("POST", "/api/v1/recipes/batch/read")).toEqual({ allowed: true, scope: "recipes:read" });
    expect(keyAccessFor("POST", "/api/v1/recipes/batch/delete")).toEqual({ allowed: true, scope: "recipes:write" });
  });

  it("picks the read or write scope by method", () => {
    expect(keyAccessFor("GET", "/api/v1/recipes/:id")).toEqual({ allowed: true, scope: "recipes:read" });
    expect(keyAccessFor("PUT", "/api/v1/recipes/:id")).toEqual({ allowed: true, scope: "recipes:write" });
    expect(keyAccessFor("POST", "/api/v1/shopping-list/items")).toEqual({ allowed: true, scope: "shopping_list:write" });
    // The answer names the recipe and its ingredients, so the list scope alone is not enough to put one there
    expect(keyAccessFor("POST", "/api/v1/shopping-list/recipes")).toEqual({ allowed: true, scope: "shopping_list:write", alsoNeeds: ["recipes:read"] });
    expect(keyAccessFor("POST", "/api/v1/shopping-list/recipes/batch")).toEqual({ allowed: true, scope: "shopping_list:write", alsoNeeds: ["recipes:read"] });
    expect(keyAccessFor("POST", "/api/v1/shopping-list/recipes/batch/undo")).toEqual({ allowed: true, scope: "shopping_list:write" });
    expect(keyAccessFor("DELETE", "/api/v1/shopping-list/recipes/some-id")).toEqual({ allowed: true, scope: "shopping_list:write" });
  });

  it("knows the open and any-read routes", () => {
    expect(keyAccessFor("GET", "/api/v1/openapi.json")).toEqual({ allowed: true, scope: "open" });
    expect(keyAccessFor("POST", "/api/v1/openapi.json")).toEqual({ allowed: false });
    expect(keyAccessFor("GET", "/api/v1/live")).toEqual({ allowed: true, scope: "any_read" });
  });

  it("refuses session-only and closed routes", () => {
    expect(keyAccessFor("GET", "/api/v1/api-keys")).toEqual({ allowed: false });
    expect(keyAccessFor("GET", "/api/v1/meal-plan/calendar-feed")).toEqual({ allowed: false });
    expect(keyAccessFor("POST", "/api/v1/discover")).toEqual({ allowed: false });
  });

  it("puts share links under their own scopes, not the recipe ones", () => {
    expect(keyAccessFor("GET", "/api/v1/recipes/:id/share-links")).toEqual({ allowed: true, scope: "share_links:read" });
    expect(keyAccessFor("POST", "/api/v1/recipes/:id/share-links")).toEqual({ allowed: true, scope: "share_links:write" });
    expect(keyAccessFor("DELETE", "/api/v1/recipes/:id/share-links/:linkId")).toEqual({ allowed: true, scope: "share_links:write" });
    expect(keyAccessFor("GET", "/api/v1/me/share-links")).toEqual({ allowed: true, scope: "share_links:read" });
  });

  it("reads recipes for what is at home with the recipe scope, and the staples with the shopping list's", () => {
    expect(keyAccessFor("GET", "/api/v1/cook")).toEqual({ allowed: true, scope: "recipes:read" });
    expect(keyAccessFor("GET", "/api/v1/cook/suggestions")).toEqual({ allowed: true, scope: "recipes:read" });
    expect(keyAccessFor("GET", "/api/v1/cook/similar")).toEqual({ allowed: true, scope: "recipes:read" });
    expect(keyAccessFor("GET", "/api/v1/cooked")).toEqual({ allowed: true, scope: "recipes:read" });
    expect(keyAccessFor("GET", "/api/v1/staples")).toEqual({ allowed: true, scope: "shopping_list:read" });
    expect(keyAccessFor("PUT", "/api/v1/staples")).toEqual({ allowed: true, scope: "shopping_list:write" });
    expect(keyAccessFor("GET", "/api/v1/meal-plan/suggestions")).toEqual({ allowed: true, scope: "meal_plan:read" });
    expect(keyAccessFor("GET", "/api/v1/meal-plan/matches")).toEqual({ allowed: true, scope: "meal_plan:read", alsoNeeds: ["recipes:read"] });
    expect(keyAccessFor("POST", "/api/v1/meal-plan/shopping-list")).toEqual({ allowed: true, scope: "shopping_list:write", alsoNeeds: ["meal_plan:read", "recipes:read"] });
  });

  it("lets a key read the library with the recipe scope, but never write to it", () => {
    expect(keyAccessFor("GET", "/api/v1/library")).toEqual({ allowed: true, scope: "recipes:read" });
    expect(keyAccessFor("POST", "/api/v1/library")).toEqual({ allowed: false });
  });

  it("closes only the methods a rule names, and lets the others fall through", () => {
    expect(keyAccessFor("DELETE", "/api/v1/admin/users/:id")).toEqual({ allowed: false });
    expect(keyAccessFor("GET", "/api/v1/admin/users/:id")).toEqual({ allowed: true, scope: "admin:read" });
    expect(keyAccessFor("POST", "/api/v1/admin/users/:id/ban")).toEqual({ allowed: true, scope: "admin:write" });
    expect(keyAccessFor("POST", "/api/v1/admin/users/:id/reset-link")).toEqual({ allowed: false });
    expect(keyAccessFor("POST", "/api/v1/admin/users/:id/verify-email")).toEqual({ allowed: false });
    expect(keyAccessFor("POST", "/api/v1/admin/users/:id/turn-off-two-factor")).toEqual({ allowed: false });
  });

  it("keeps setting a password session-only", () => {
    expect(keyAccessFor("POST", "/api/v1/me/password")).toEqual({ allowed: false });
  });

  it("reads profiles by username like by id, and checks a free username with the profile scope", () => {
    expect(keyAccessFor("GET", "/api/v1/users/by-username/:username/profile")).toEqual({ allowed: true, scope: "recipes:read" });
    expect(keyAccessFor("GET", "/api/v1/users/:id/profile")).toEqual({ allowed: true, scope: "recipes:read" });
    expect(keyAccessFor("GET", "/api/v1/users/username-available")).toEqual({ allowed: true, scope: "profile:read" });
    expect(keyAccessFor("PATCH", "/api/v1/me/profile")).toEqual({ allowed: true, scope: "profile:write" });
  });

  it("never lets a key change a role or make a sign-up invite", () => {
    expect(keyAccessFor("PUT", "/api/v1/admin/users/:id/role")).toEqual({ allowed: false });
    expect(keyAccessFor("POST", "/api/v1/admin/invites")).toEqual({ allowed: false });
    expect(keyAccessFor("GET", "/api/v1/admin/invites")).toEqual({ allowed: true, scope: "admin:read" });
    expect(keyAccessFor("DELETE", "/api/v1/admin/invites/:id")).toEqual({ allowed: true, scope: "admin:write" });
  });

  it("lets a key read the instance settings, never change them", () => {
    expect(keyAccessFor("GET", "/api/v1/admin/settings")).toEqual({ allowed: true, scope: "admin:read" });
    expect(keyAccessFor("PATCH", "/api/v1/admin/settings")).toEqual({ allowed: false });
  });

  it("opens the backup list and creating a backup, never the backup files", () => {
    expect(keyAccessFor("GET", "/api/v1/admin/backups")).toEqual({ allowed: true, scope: "admin:read" });
    expect(keyAccessFor("POST", "/api/v1/admin/backups")).toEqual({ allowed: true, scope: "admin:write" });
    expect(keyAccessFor("GET", "/api/v1/admin/backups/:name")).toEqual({ allowed: false });
    expect(keyAccessFor("DELETE", "/api/v1/admin/backups/:name")).toEqual({ allowed: false });
  });
});

describe("what API keys reach, route by route", () => {
  it("matches the checked-in table, so every change to a key's reach shows up in review", () => {
    const test = createTestContext();
    try {
      const routes = createApp(test.ctx).routes.filter((route) => route.path.startsWith("/api/v1/") && !["ALL", "HEAD", "OPTIONS"].includes(route.method));
      const lines = [...new Set(routes.map((route) => `${route.method} ${route.path}`))].map((key) => {
        const [method, path] = key.split(" ") as [string, string];
        const access = keyAccessFor(method, path.replaceAll(/:\w+/g, "x1"));
        return `${key} -> ${access.allowed ? [access.scope, ...(access.alsoNeeds ?? [])].join(" and ") : "closed"}`;
      });
      expect(lines.toSorted().join("\n")).toMatchSnapshot();
    } finally {
      test.cleanup();
    }
  });
});
