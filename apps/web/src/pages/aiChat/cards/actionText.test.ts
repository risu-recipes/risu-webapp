import type { AiAction, AiActionFacts } from "@risu/shared/aiActions";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/i18n/i18n";
import { actionTarget, actionText } from "./actionText";

const milk = { name: "Milk", amount: 1, unit: "l" };
const dinner = { name: "Dinner", key: "dinner" as const };
const friday = { date: "2026-12-18", slot: dinner };
const saturday = { date: "2026-12-19", slot: { name: "Brunch", key: null } };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 16, 12));
});
afterEach(() => vi.useRealTimers());

describe("actionText", () => {
  it.each<[AiActionFacts, object]>([
    [{ tool: "add_shopping_items", items: [milk, { name: "Salt", amount: null, unit: "" }] }, { title: "Add to shopping list", lines: ["1 l Milk", "Salt"] }],
    [{ tool: "update_shopping_item", before: milk, after: { ...milk, amount: 3 } }, { lines: ["3 l Milk"], warning: "Instead of 1 l Milk" }],
    [{ tool: "set_shopping_items_checked", items: [milk], checked: true }, { confirm: "Check off", done: "Checked off" }],
    [{ tool: "set_shopping_items_checked", items: [milk], checked: false }, { confirm: "Uncheck", done: "Open again" }],
    [{ tool: "delete_shopping_item", item: milk }, { title: "Take off the shopping list", lines: ["1 l Milk"] }],
    [{ tool: "remove_recipe_from_shopping_list", title: "Stew" }, { lines: ["Stew"], details: "With all its ingredients" }],
    [{ tool: "add_recipe_to_shopping_list", title: "Stew", makes: { amount: 2, unit: "servings" }, amountMultiplier: 2, isOnList: true }, { details: "4 servings", warning: "Replaces what is on the list for it" }],
    [{ tool: "add_recipe_to_shopping_list", title: "Stew", makes: { amount: 0, unit: "" }, amountMultiplier: 2, isOnList: false }, { details: "×2", warning: undefined }],
    [{ tool: "add_meal_plan_to_shopping_list", from: "2026-12-18", to: "2026-12-18", recipes: [{ title: "Stew", makes: { amount: 4, unit: "servings" }, amountMultiplier: 1.5 }, { title: "Cookies", makes: { amount: 12, unit: "cookies" }, amountMultiplier: 1 }] }, { lines: ["Stew · 6 servings", "Cookies · 12 cookies"], details: "Fri 18 Dec" }],
    [{ tool: "add_meal_plan_to_shopping_list", from: "2027-01-04", to: "2027-01-10", recipes: [{ title: "Stew", makes: { amount: 0, unit: "" }, amountMultiplier: 2 }] }, { lines: ["Stew · ×2"], details: "4\u2009–\u200910 Jan 2027" }],
    [{ tool: "add_meal_plan_entry", title: "Stew", servings: 6, to: friday, replaces: "Pasta" }, { details: "Fri 18 Dec, Dinner · 6 servings", warning: "Replaces Pasta" }],
    [{ tool: "move_meal_plan_entry", title: "Stew", from: friday, to: saturday, swapsWith: null }, { details: "From Fri 18 Dec, Dinner to Sat 19 Dec, Brunch", warning: undefined }],
    [{ tool: "move_meal_plan_entry", title: "Stew", from: friday, to: saturday, swapsWith: "Pasta" }, { warning: "Swaps places with Pasta" }],
    [{ tool: "delete_meal_plan_entry", title: "Stew", from: friday }, { title: "Take out of the meal plan", details: "Fri 18 Dec, Dinner" }],
    [{ tool: "mark_cooked", title: "Stew", cookedAt: null }, { details: "Now" }],
    [{ tool: "mark_cooked", title: "Stew", cookedAt: new Date(2026, 11, 18, 20).toISOString() }, { details: "Fri 18 Dec" }],
    [{ tool: "mark_cooked", title: "Stew", cookedAt: new Date(2025, 11, 18, 20).toISOString() }, { details: "Thu, 18 Dec 2025" }],
  ])("says what $tool does", (facts, expected) => {
    expect(actionText(facts)).toMatchObject(expected);
  });

  it("writes numbers the German way", async () => {
    await i18n.changeLanguage("de");
    try {
      expect(actionText({ tool: "add_meal_plan_entry", title: "Eintopf", servings: 2.5, to: friday, replaces: null }).details).toContain("2,5 Portionen");
    } finally {
      await i18n.changeLanguage("en");
    }
  });

  it("leads to what changed", () => {
    const action = (facts: AiActionFacts): AiAction => ({ input: { id: "r1" }, facts });
    expect(actionTarget(action({ tool: "mark_cooked", title: "Stew", cookedAt: null }))).toEqual({ path: "/recipe/r1", label: "Open recipe" });
    expect(actionTarget(action({ tool: "delete_meal_plan_entry", title: "Stew", from: friday })).path).toBe("/meal-plan");
    expect(actionTarget(action({ tool: "delete_shopping_item", item: milk })).path).toBe("/shopping-list");
  });
});
