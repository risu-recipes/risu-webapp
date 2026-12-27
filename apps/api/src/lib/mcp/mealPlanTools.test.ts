import type { MealPlanEntry, MealPlanFillResult, MealPlanInfo, MealPlanMatches, MealPlanRule, MealPlanView, PlanToListResult } from "@risu/shared/mealPlan";
import type { ShoppingList } from "@risu/shared/shopping";
import { describe, expect, it } from "bun:test";
import { createTestUser } from "../../test/authHelpers";
import { createHousehold } from "../../test/householdHelpers";
import { useMcpTestApp } from "../../test/mcpHelpers";

const mcp = useMcpTestApp();
const { toolData, toolError } = mcp;

const range = { from: "2026-12-14", to: "2026-12-20" };
const everyDay = [1, 2, 3, 4, 5, 6, 7];

async function slotsOf(secret: string) {
  return (await toolData<MealPlanView>(secret, "get_meal_plan", range)).plan.slots;
}

/** Takes an hour, so a rule with maxTotalMinutes 30 leaves it out */
async function createHourLongRecipe(secret: string, title = "Bread"): Promise<string> {
  return (await mcp.createRecipe(secret, { title, cookingTime: 3600 })).id;
}

async function createRule(secret: string, slotId: string, overrides: Record<string, unknown> = {}): Promise<MealPlanRule> {
  return toolData<MealPlanRule>(secret, "create_meal_plan_rule", { name: "Any", slotIds: [slotId], weekdays: everyDay, ...overrides });
}

describe("meal plan rule tools", () => {
  it("creates, lists, replaces and deletes rules", async () => {
    const { secret } = await mcp.setup();
    const [slot] = await slotsOf(secret);
    await createHourLongRecipe(secret);
    const before = (await toolData<{ rules: MealPlanRule[] }>(secret, "list_meal_plan_rules")).rules.length;

    const created = await createRule(secret, slot.id, { weekdays: [3, 1, 1] });
    expect(created).toMatchObject({ name: "Any", weekdays: [1, 3], categoryIds: [], labelScope: "household", matchCount: 1 });
    const listed = (await toolData<{ rules: MealPlanRule[] }>(secret, "list_meal_plan_rules")).rules;
    expect(listed).toHaveLength(before + 1);

    const replaced = await toolData<MealPlanRule>(secret, "update_meal_plan_rule", { id: created.id, name: "Quick", slotIds: [slot.id], weekdays: [5], maxTotalMinutes: 30 });
    expect(replaced).toMatchObject({ id: created.id, name: "Quick", weekdays: [5], maxTotalMinutes: 30, matchCount: 0 });

    expect(await toolData(secret, "delete_meal_plan_rule", { id: created.id })).toEqual({ id: created.id });
    expect((await toolData<{ rules: MealPlanRule[] }>(secret, "list_meal_plan_rules")).rules).toHaveLength(before);
    expect(await toolError(secret, "delete_meal_plan_rule", { id: created.id })).toContain("not found");
  });

  it("validates rules like the REST API", async () => {
    const { secret } = await mcp.setup();
    const [slot] = await slotsOf(secret);
    expect(await toolError(secret, "create_meal_plan_rule", { name: "x", slotIds: ["missing"], weekdays: everyDay })).toContain("Unknown slot");
    expect(await toolError(secret, "create_meal_plan_rule", { name: "x", slotIds: [slot.id], weekdays: [8] })).toBeTruthy();
    expect(await toolError(secret, "create_meal_plan_rule", { name: "x", slotIds: [slot.id], weekdays: everyDay, unknown: 1 })).toBeTruthy();
  });

  it("previews a rule with a read-only key without saving it", async () => {
    const { alice, secret } = await mcp.setup();
    const [slot] = await slotsOf(secret);
    await createHourLongRecipe(secret);
    const reader = await mcp.createKey(alice, ["meal_plan:read"]);
    const before = (await toolData<{ rules: MealPlanRule[] }>(reader, "list_meal_plan_rules")).rules.length;

    expect(await toolData(reader, "preview_meal_plan_rule", { slotIds: [slot.id], weekdays: everyDay })).toEqual({ matchCount: 1 });
    expect(await toolData(reader, "preview_meal_plan_rule", { slotIds: [slot.id], weekdays: everyDay, maxTotalMinutes: 30 })).toEqual({ matchCount: 0 });
    expect((await toolData<{ rules: MealPlanRule[] }>(reader, "list_meal_plan_rules")).rules).toHaveLength(before);
  });
});

describe("list_meal_plan_matches", () => {
  it("lists what the rules allow for a slot, with a read-only key", async () => {
    const { alice, secret } = await mcp.setup();
    const [slot, other] = await slotsOf(secret);
    const recipeId = await createHourLongRecipe(secret);
    await toolData(secret, "create_meal_plan_rule", { name: "Any", slotIds: [slot.id], weekdays: everyDay });
    const planOnly = await mcp.createKey(alice, ["meal_plan:read"]);
    expect(await toolError(planOnly, "list_meal_plan_matches", { date: "2026-12-16", slotId: slot.id })).toContain("recipes:read");
    const reader = await mcp.createKey(alice, ["meal_plan:read", "recipes:read"]);
    const found = await toolData<MealPlanMatches>(reader, "list_meal_plan_matches", { date: "2026-12-16", slotId: slot.id });
    expect(found).toMatchObject({ total: 1, matches: [{ recipe: { id: recipeId }, useUp: null }] });
    expect(await toolData<MealPlanMatches>(reader, "list_meal_plan_matches", { date: "2026-12-16", slotId: other.id })).toEqual({ total: 0, matches: [] });
    expect(await toolError(reader, "list_meal_plan_matches", { date: "2026-12-16", slotId: "missing" })).toContain("Unknown slot");
  });
});

describe("meal plan tools", () => {
  it("picks another recipe for a filled entry", async () => {
    const { secret } = await mcp.setup();
    const [slot] = await slotsOf(secret);
    await createHourLongRecipe(secret, "Bread");
    await createRule(secret, slot.id);
    const day = { from: "2026-12-14", to: "2026-12-14" };
    const filled = await toolData<MealPlanFillResult>(secret, "fill_meal_plan", day);
    const entry = filled.entries.find((item) => item.slotId === slot.id)!;
    expect(await toolError(secret, "reroll_meal_plan_entry", { id: entry.id })).toContain("No other recipe");

    await createHourLongRecipe(secret, "Soup");
    const rerolled = await toolData<MealPlanEntry>(secret, "reroll_meal_plan_entry", { id: entry.id });
    expect(rerolled).toMatchObject({ id: entry.id, title: entry.title === "Bread" ? "Soup" : "Bread" });
  });

  it("says what a private recipe needs before a household can plan it, and takes it once it is shared", async () => {
    const { alice, secret } = await mcp.setup();
    createHousehold(mcp.test.ctx, [alice, await createTestUser(mcp.test.ctx)]);
    const [slot] = await slotsOf(secret);
    const { id } = await mcp.createRecipe(secret, { title: "Curry", visibility: "private" });
    const entry = { date: "2026-12-15", slotId: slot.id, recipeId: id };
    expect(await toolError(secret, "add_meal_plan_entry", entry)).toContain("visibility has to be household or public");

    await toolData(secret, "update_recipe", { id, changes: { visibility: "household" } });
    expect((await toolData<MealPlanEntry>(secret, "add_meal_plan_entry", entry)).recipeId).toBe(id);
  });

  it("replaces the slots and drops the entries of removed ones", async () => {
    const { secret } = await mcp.setup();
    const [first, second] = await slotsOf(secret);
    await toolData(secret, "add_meal_plan_entry", { date: "2026-12-15", slotId: second.id, title: "Soup" });

    const plan = await toolData<MealPlanInfo>(secret, "set_meal_plan_slots", { slots: [{ id: first.id, name: "Morning" }, { name: "Snack" }] });
    expect(plan.slots.map((slot) => slot.name)).toEqual(["Morning", "Snack"]);
    expect((await toolData<MealPlanView>(secret, "get_meal_plan", range)).entries).toEqual([]);
    expect(await toolError(secret, "set_meal_plan_slots", { slots: [{ id: "missing", name: "x" }] })).toContain("Unknown or repeated slot id");
  });

  it("changes the settings", async () => {
    const { secret } = await mcp.setup();
    expect((await toolData<MealPlanInfo>(secret, "update_meal_plan_settings", { fillDays: 3 })).fillDays).toBe(3);
    expect(await toolData<MealPlanInfo>(secret, "update_meal_plan_settings", { useUpIngredients: false })).toMatchObject({ useUpIngredients: false, fillDays: 3 });
    expect(await toolError(secret, "update_meal_plan_settings", {})).toContain("at least one field");
    expect(await toolError(secret, "update_meal_plan_settings", { fillDays: 99 })).toBeTruthy();
  });

  it("refuses every write to a read-only key", async () => {
    const { alice, secret } = await mcp.setup();
    const [slot] = await slotsOf(secret);
    const rule = await createRule(secret, slot.id);
    const reader = await mcp.createKey(alice, ["meal_plan:read"]);
    const ruleArgs = { name: "x", slotIds: [slot.id], weekdays: everyDay };
    for (const [name, args] of [
      ["reroll_meal_plan_entry", { id: "x" }],
      ["set_meal_plan_slots", { slots: [{ id: slot.id, name: "x" }] }],
      ["update_meal_plan_settings", { fillDays: 3 }],
      ["create_meal_plan_rule", ruleArgs],
      ["update_meal_plan_rule", { id: rule.id, ...ruleArgs }],
      ["delete_meal_plan_rule", { id: rule.id }],
    ] as const) {
      expect(await toolError(reader, name, args)).toContain("needs the meal_plan:write scope");
    }
    const writer = await mcp.createKey(alice, ["meal_plan:write"]);
    expect(await toolError(writer, "list_meal_plan_rules")).toContain("needs the meal_plan:read scope");
    expect(await toolError(writer, "preview_meal_plan_rule", ruleArgs)).toContain("needs the meal_plan:read scope");
  });

  it("shares the rules with the household and keeps them from others", async () => {
    const { alice, secret } = await mcp.setup();
    const bob = await createTestUser(mcp.test.ctx);
    const carol = await createTestUser(mcp.test.ctx);
    createHousehold(mcp.test.ctx, [alice, bob]);
    const rule = await createRule(secret, (await slotsOf(secret))[0].id);

    const carolKey = await mcp.createKey(carol);
    expect(await toolError(carolKey, "delete_meal_plan_rule", { id: rule.id })).toContain("not found");
    const bobKey = await mcp.createKey(bob);
    expect((await toolData<{ rules: MealPlanRule[] }>(bobKey, "list_meal_plan_rules")).rules.map((item) => item.id)).toContain(rule.id);
    await toolData(bobKey, "delete_meal_plan_rule", { id: rule.id });
    expect((await toolData<{ rules: MealPlanRule[] }>(secret, "list_meal_plan_rules")).rules.map((item) => item.id)).not.toContain(rule.id);
  });
});

describe("add_meal_plan_to_shopping_list", () => {
  it("puts the planned recipes on the shopping list", async () => {
    const { secret } = await mcp.setup();
    const [slot] = await slotsOf(secret);
    const recipeId = await createHourLongRecipe(secret);
    await toolData(secret, "add_meal_plan_entry", { date: "2026-12-15", slotId: slot.id, recipeId, servings: 8 });
    await toolData(secret, "add_meal_plan_entry", { date: "2026-12-16", slotId: slot.id, title: "Leftovers" });

    const result = await toolData<PlanToListResult>(secret, "add_meal_plan_to_shopping_list", range);
    expect(result.added).toMatchObject([{ recipeId, servings: 8, amountMultiplier: 2 }]);
    expect(result.skipped).toMatchObject([{ title: "Leftovers", reason: "manual" }]);
    expect((await toolData<ShoppingList>(secret, "get_shopping_list")).recipes.map((group) => group.recipeId)).toEqual([recipeId]);
    expect(await toolError(secret, "add_meal_plan_to_shopping_list", { from: "2026-12-20", to: "2026-12-14" })).toContain("from must not be after to");
  });

  it("needs shopping_list:write, meal_plan:read and recipes:read", async () => {
    const { alice } = await mcp.setup();
    const shoppingOnly = await mcp.createKey(alice, ["shopping_list:read", "shopping_list:write"]);
    expect(await toolError(shoppingOnly, "add_meal_plan_to_shopping_list", range)).toContain("needs the meal_plan:read scope");
    const planOnly = await mcp.createKey(alice, ["meal_plan:read", "meal_plan:write", "shopping_list:read"]);
    expect(await toolError(planOnly, "add_meal_plan_to_shopping_list", range)).toContain("needs the shopping_list:write scope");
    const noRecipes = await mcp.createKey(alice, ["meal_plan:read", "shopping_list:write"]);
    expect(await toolError(noRecipes, "add_meal_plan_to_shopping_list", range)).toContain("needs the recipes:read scope");
    const all = await mcp.createKey(alice, ["meal_plan:read", "shopping_list:write", "recipes:read"]);
    expect((await toolData<PlanToListResult>(all, "add_meal_plan_to_shopping_list", range)).added).toEqual([]);
  });
});
