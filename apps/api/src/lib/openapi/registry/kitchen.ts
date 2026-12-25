import type { Staples } from "@risu/shared/foods/pantry";
import type { MealPlanMatches, MealPlanSuggestions } from "@risu/shared/mealPlan";
import { staplesInputSchema } from "@risu/shared/foods/pantry";
import {
  entryInputSchema,
  entryPatchSchema,
  fillSchema,
  matchesQuerySchema,
  planSettingsSchema,
  planToListSchema,
  rangeQuerySchema,
  ruleInputSchema,
  rulePreviewSchema,
  slotsSchema,
  suggestionsQuerySchema,
} from "@risu/shared/mealPlan";
import { batchShoppingSchema, maxBatchShopping, shoppingAddedSchema } from "@risu/shared/recipeBatch";
import { addRecipeSchema, checkItemsSchema, manualItemPatchSchema, manualItemSchema, recipeServingsSchema, restoreSchema } from "@risu/shared/shopping";
import { z } from "zod";
import { tagged } from "../routeDoc";
import { answer, anyObject, named, recipeSummarySchema } from "../schemas";

const shopping = tagged("Shopping list");
const plan = tagged("Meal plan");

const shoppingList = named("ShoppingList", z.object({
  id: z.string(),
  version: z.number().int().describe("Counts up with every change"),
  household: z.object({ id: z.string(), name: z.string() }).nullable(),
  recipes: z.array(anyObject),
  manual: z.array(anyObject),
}));
const removal = named("ShoppingRemoval", z.object({ list: shoppingList, removed: anyObject }));
const rules = named("MealPlanRules", z.object({ rules: z.array(anyObject) }));
const staples = answer<Staples>()("Staples", z.object({ foodIds: z.array(z.string()), household: z.boolean().describe("The list belongs to your household") }));
const useUpFields = { shared: z.array(z.string()), days: z.array(z.string()), toBuy: z.number().int() };
const suggestions = answer<MealPlanSuggestions>()("MealPlanSuggestions", z.object({ suggestions: z.array(z.object({ recipe: recipeSummarySchema, ...useUpFields })) }));
const matches = answer<MealPlanMatches>()("MealPlanMatches", z.object({
  matches: z.array(z.object({ recipe: recipeSummarySchema, useUp: z.object(useUpFields).nullable().describe("What it uses up of the days before; null when it shares nothing or the plan does not use up ingredients") })),
  total: z.number().int().describe("How many recipes match in all, also beyond `limit`"),
}));

export const kitchenRoutes = [
  shopping.get("/api/v1/shopping-list", "Get the shopping list", "session", { description: "Your list, or the household's while you are in one.", response: shoppingList }),
  shopping.post("/api/v1/shopping-list/recipes", "Add a recipe's ingredients", "session", { description: "All of them replace the recipe's earlier group. With `ingredientIds` only those lines are added, to its group when it has one; an id the recipe does not have answers 400.", body: addRecipeSchema, response: shoppingList, status: 201 }),
  shopping.post("/api/v1/shopping-list/recipes/batch", "Add the ingredients of many recipes", "session", {
    description: `Up to ${maxBatchShopping} recipes, in the servings each is written for. A recipe already on the list stays as it is; one of which only some lines are there gets the others. \`added\` is what to send to undo it. A recipe that is gone or not open to you answers \`404 recipes_gone\` and nothing happens.`,
    body: batchShoppingSchema,
    response: named("ShoppingBatch", z.object({ list: shoppingList, added: shoppingAddedSchema })),
    status: 201,
  }),
  shopping.post("/api/v1/shopping-list/recipes/batch/undo", "Take off what a batch added", "session", { description: "What is gone from the list by now is skipped.", body: shoppingAddedSchema, response: shoppingList }),
  shopping.patch("/api/v1/shopping-list/recipes/:id", "Change the servings of a recipe on the list", "session", { body: recipeServingsSchema, response: shoppingList }),
  shopping.delete("/api/v1/shopping-list/recipes/:id", "Remove a recipe from the list", "session", { response: removal }),
  shopping.post("/api/v1/shopping-list/items", "Add an item by hand", "session", { body: manualItemSchema, response: shoppingList, status: 201 }),
  shopping.post("/api/v1/shopping-list/items/check", "Check or uncheck items", "session", { body: checkItemsSchema, response: shoppingList }),
  shopping.patch("/api/v1/shopping-list/items/:id", "Edit a manual item", "session", { body: manualItemPatchSchema, response: shoppingList }),
  shopping.delete("/api/v1/shopping-list/items/:id", "Remove an item", "session", { response: removal }),
  shopping.post("/api/v1/shopping-list/clear-checked", "Remove all checked items", "session", { response: removal }),
  shopping.post("/api/v1/shopping-list/clear", "Empty the list", "session", { response: removal }),
  shopping.post("/api/v1/shopping-list/restore", "Put back what a removal returned (undo)", "session", { body: restoreSchema, response: shoppingList }),
  shopping.get("/api/v1/staples", "Get the pantry basics", "session", { description: "The foods that count as available in every search: your household's list while you are in one, else your own; a default set of basics until it is changed.", response: staples }),
  shopping.put("/api/v1/staples", "Set the pantry basics", "session", { description: "Replaces the list; food ids the food list does not have are dropped.", body: staplesInputSchema, response: staples }),
  plan.get("/api/v1/meal-plan", "Get the plan for a date range", "session", { description: "Your plan, or the household's while you are in one. `plan.timezone` decides `plan.today`: your own time zone, or for a household's plan that of its manager (`plan.household.manager`); the server's when none is set.", query: rangeQuerySchema, response: anyObject }),
  plan.get("/api/v1/meal-plan/suggestions", "Recipes that use what you buy for the days before a slot", "session", {
    description: "Up to 3 recipes the plan may pick and you may read that share fresh foods with the recipes planned from today up to the day before `date`, best first, as summaries.",
    query: suggestionsQuerySchema,
    response: suggestions,
  }),
  plan.get("/api/v1/meal-plan/matches", "Recipes the rules allow for a slot", "session", {
    description:
      "What the fill would pick from for this slot and day: the recipes that pass a rule of the slot and weekday, without the one the slot holds. In a household plan only recipes every member may read. Empty without a rule for the slot. When the plan uses up ingredients, recipes that do come first, best first; then the ones cooked or planned longest ago. An API key needs `recipes:read` as well.",
    query: matchesQuerySchema,
    response: matches,
  }),
  plan.put("/api/v1/meal-plan/slots", "Set the meal slots", "session", { body: slotsSchema, response: anyObject }),
  plan.patch("/api/v1/meal-plan/settings", "Change the plan settings", "session", { body: planSettingsSchema, response: anyObject }),
  plan.get("/api/v1/meal-plan/rules", "List the planning rules", "session", { response: rules }),
  plan.post("/api/v1/meal-plan/rules", "Create a rule", "session", { body: ruleInputSchema, response: anyObject, status: 201 }),
  plan.post("/api/v1/meal-plan/rules/preview", "Preview which recipes a rule matches", "session", { body: rulePreviewSchema, response: anyObject }),
  plan.put("/api/v1/meal-plan/rules/:id", "Replace a rule", "session", { body: ruleInputSchema, response: anyObject }),
  plan.delete("/api/v1/meal-plan/rules/:id", "Delete a rule", "session"),
  plan.post("/api/v1/meal-plan/entries", "Put a recipe on a day", "session", { body: entryInputSchema, response: anyObject, status: 201 }),
  plan.patch("/api/v1/meal-plan/entries/:id", "Change an entry", "session", { body: entryPatchSchema, response: anyObject }),
  plan.delete("/api/v1/meal-plan/entries/:id", "Delete an entry", "session"),
  plan.post("/api/v1/meal-plan/entries/:id/reroll", "Pick another recipe for a generated entry", "session", { response: anyObject }),
  plan.post("/api/v1/meal-plan/fill", "Fill empty slots from the rules", "session", { body: fillSchema, bodyOptional: true, response: anyObject }),
  plan.get("/api/v1/meal-plan/calendar-feed", "Get the calendar feed link", "session", {
    description: "The feed link is a secret that shows the plan without a login, so API keys cannot read or renew it.",
    response: anyObject,
  }),
  plan.post("/api/v1/meal-plan/calendar-feed", "Create or renew the calendar feed link", "session", { response: anyObject, status: 201 }),
  plan.delete("/api/v1/meal-plan/calendar-feed", "Switch the calendar feed off", "session"),
  plan.post("/api/v1/meal-plan/shopping-list", "Add the recipes of a date range to the shopping list", "session", {
    description: "`servings` sets, per recipe, the total to shop for over the range: entries of the range that are on the list already count towards it, and only the rest is added.",
    body: planToListSchema,
    response: anyObject,
  }),
  plan.get("/api/v1/calendar/:file", "iCalendar feed of the meal plan", "none", {
    rateLimited: true,
    description: "`:file` is `<token>.ics`. The token is the secret; answers `304` when the feed did not change.",
    contentType: "text/calendar",
  }),
];
