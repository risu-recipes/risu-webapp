import type { MealPlanView } from "@risu/shared/mealPlan";
import type { CookingHistory } from "@risu/shared/recipe";
import type { ShoppingItem, ShoppingList } from "@risu/shared/shopping";
import type { ToolData } from "../../mcp/defineTool";
import type { ReadTool } from "./chatTools";
import type { ShortIds } from "./shortIds";
import { dateInZone } from "@risu/shared/calendarDate";
import { scaledAmount } from "@risu/shared/shoppingMerge";

/** Far more than a household shops for or remembers; keeps the request small */
const maxLines = 300;

interface ViewOptions {
  ids: ShortIds;
  timezone: string;
}

function shoppingListView({ recipes, manual }: ShoppingList, { ids }: ViewOptions) {
  let left = maxLines;
  const take = (items: ShoppingItem[], multiplier = 1) => {
    const taken = items.slice(0, left);
    left -= taken.length;
    return taken.map((item) => ({ id: ids.shorten("item", item.id), name: item.name, amount: scaledAmount(item, multiplier), unit: item.unit, checked: item.checked }));
  };
  const ownItems = take(manual);
  const groups = recipes.map(({ id, recipeTitle, amountMultiplier, items }) => ({ id: ids.shorten("list", id), title: recipeTitle, items: take(items, amountMultiplier) }));
  const total = manual.length + recipes.reduce((sum, { items }) => sum + items.length, 0);
  return { ownItems, recipes: groups, ...(total > maxLines ? { leftOut: total - maxLines } : {}) };
}

/** Without what a household member can't eat, and without names */
const mealPlanView = ({ plan, entries }: MealPlanView, { ids }: ViewOptions) => ({
  today: plan.today,
  meals: entries.map(({ id, date, slotId, title, recipeId, available, servings }) => ({
    id: ids.shorten("meal", id),
    date,
    slotId: ids.shorten("slot", slotId),
    title,
    recipeId: recipeId && available ? ids.shorten("r", recipeId) : null,
    servings,
  })),
});

const historyView = ({ items }: CookingHistory, { ids, timezone }: ViewOptions) => ({
  cooked: items.slice(0, maxLines).map(({ cookedAt, cook, title, recipe }) => ({
    date: dateInZone(new Date(cookedAt), timezone),
    title,
    recipeId: recipe && !("server" in recipe) ? ids.shorten("r", recipe.id) : null,
    by: cook.own ? "the person" : "somebody else in the household",
  })),
  ...(items.length > maxLines ? { leftOut: items.length - maxLines } : {}),
});

/** What the provider gets of an answer of the MCP tool: only what is needed to talk about it */
export function readView(tool: ReadTool, data: ToolData, options: ViewOptions): unknown {
  switch (tool) {
    case "get_shopping_list":
      return shoppingListView(data as unknown as ShoppingList, options);
    case "get_meal_plan":
      return mealPlanView(data as unknown as MealPlanView, options);
    case "list_cooking_history":
      return historyView(data as unknown as CookingHistory, options);
  }
}
