import { describe, expect, it } from "vitest";
import { applyChange, withResyncs } from "./liveContext";

const start = { recipes: 0, changedRecipes: {}, recipeResyncs: 0, categories: 0, labels: 0, household: 0, membership: 0, householdInvites: 0, collections: 0, mealPlan: 0, shoppingListVersion: 0, shoppingListResyncs: 0, notifications: 0, unreadNotifications: null, deletedRecipeIds: null };

describe("applyChange", () => {
  it("counts changes of recipes, categories and labels", () => {
    const state = applyChange(applyChange(start, { resource: "recipe", id: "r1" }), { resource: "recipe", id: "r2" });
    expect(state.recipes).toBe(2);
    expect(state.deletedRecipeIds).toBeNull();
    expect(applyChange(start, { resource: "categories" }).categories).toBe(1);
    expect(applyChange(start, { resource: "labels" }).labels).toBe(1);
  });

  it("counts the changes of each recipe by id, and lets every recipe reload for a change without one", () => {
    const state = applyChange(applyChange(applyChange(start, { resource: "recipe", id: "r1" }), { resource: "recipe", id: "r1" }), { resource: "recipe", id: "r2" });
    expect(state.changedRecipes).toEqual({ r1: 2, r2: 1 });
    expect(state.recipeResyncs).toBe(0);
    expect(applyChange(state, { resource: "recipe" }).recipeResyncs).toBe(1);
  });

  it("remembers which recipes were deleted", () => {
    const state = applyChange(applyChange(start, { resource: "recipe", id: "r1", deleted: true }), { resource: "recipe", id: "r2" });
    expect(state.deletedRecipeIds).toEqual(["r1"]);
    expect(state.recipes).toBe(2);
    expect(applyChange(state, { resource: "recipe", deletedIds: ["r3", "r4"] }).deletedRecipeIds).toEqual(["r1", "r3", "r4"]);
  });

  it("counts changes of collections", () => {
    expect(applyChange(start, { resource: "collection", id: "c1" }).collections).toBe(1);
  });

  it("counts changes of the meal plan", () => {
    expect(applyChange(applyChange(start, { resource: "mealPlan", version: 2 }), { resource: "mealPlan", version: 3 }).mealPlan).toBe(2);
  });

  it("keeps the highest shopping list version", () => {
    const first = applyChange(start, { resource: "shoppingList", version: 5 });
    expect(first.shoppingListVersion).toBe(5);
    expect(applyChange(first, { resource: "shoppingList", version: 3 }).shoppingListVersion).toBe(5);
    expect(applyChange(first, { resource: "shoppingList", version: 9 }).shoppingListVersion).toBe(9);
  });

  it("reloads the household and the plan for a household change, without a new list or connection", () => {
    const withList = applyChange(start, { resource: "shoppingList", version: 7 });
    const changed = applyChange(withList, { resource: "household" });
    expect(changed).toMatchObject({ household: 1, mealPlan: 1, membership: 0, shoppingListVersion: 7 });
  });

  it("counts changes of the received invites", () => {
    expect(applyChange(start, { resource: "householdInvites" }).householdInvites).toBe(1);
  });

  it("starts the shopping list version over when the viewer joins or leaves a household", () => {
    const withList = applyChange(start, { resource: "shoppingList", version: 7 });
    const moved = applyChange(withList, { resource: "householdMembership" });
    expect(moved).toMatchObject({ shoppingListVersion: 0, membership: 1, household: 1, mealPlan: 1 });
    expect(applyChange(moved, { resource: "shoppingList", version: 2 }).shoppingListVersion).toBe(2);
  });

  it("counts notification changes and keeps the latest unread count", () => {
    const first = applyChange(start, { resource: "notifications", unread: 3 });
    expect(first).toMatchObject({ notifications: 1, unreadNotifications: 3 });
    const second = applyChange(first, { resource: "notifications" });
    expect(second).toMatchObject({ notifications: 2, unreadNotifications: 3 });
    expect(applyChange(second, { resource: "notifications", unread: 0 }).unreadNotifications).toBe(0);
  });

  it("ignores an unknown resource", () => {
    expect(applyChange(start, { resource: "other" } as never)).toBe(start);
  });
});

describe("withResyncs", () => {
  it("changes nothing before the first connection", () => {
    expect(withResyncs(start, 0)).toBe(start);
  });

  it("raises every counter on the first connection but the membership, and leaves the list's version as announced", () => {
    expect(withResyncs({ ...start, shoppingListVersion: 3, unreadNotifications: 2 }, 1)).toEqual({
      ...start,
      recipes: 1,
      recipeResyncs: 1,
      categories: 1,
      labels: 1,
      household: 1,
      householdInvites: 1,
      collections: 1,
      mealPlan: 1,
      shoppingListVersion: 3,
      shoppingListResyncs: 1,
      notifications: 1,
      unreadNotifications: 2,
    });
  });

  it("leaves the membership alone after a reconnect, too", () => {
    expect(withResyncs({ ...start, changedRecipes: { r1: 2 } }, 3)).toMatchObject({ recipes: 3, recipeResyncs: 3, changedRecipes: { r1: 2 }, household: 3, membership: 0, deletedRecipeIds: null });
  });
});
