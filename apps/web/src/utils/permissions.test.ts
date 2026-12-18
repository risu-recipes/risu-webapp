import { describe, expect, it } from "vitest";
import { canEditRecipe, isAdmin } from "./permissions";

describe("isAdmin", () => {
  it("is true only for the admin role", () => {
    expect(isAdmin({ role: "admin" })).toBe(true);
    expect(isAdmin({ role: "user" })).toBe(false);
    expect(isAdmin(null)).toBe(false);
  });
});

describe("canEditRecipe", () => {
  const recipe = { owner: { id: "u1", username: "jan", displayName: "Jan" } };

  it("lets the owner edit", () => {
    expect(canEditRecipe(recipe, { id: "u1" })).toBe(true);
  });

  it("does not let other users or visitors edit", () => {
    expect(canEditRecipe(recipe, { id: "u2" })).toBe(false);
    expect(canEditRecipe(recipe, null)).toBe(false);
  });

  it("gives admins no access to other people's recipes", () => {
    expect(canEditRecipe(recipe, { id: "admin-1" })).toBe(false);
  });
});
