import { staplesInputSchema } from "@risu/shared/foods/pantry";
import {
  entryInputSchema,
  entryPatchSchema,
  fillSchema,
  planSettingsSchema,
  planToListSchema,
  rangeQuerySchema,
  ruleInputSchema,
  rulePreviewSchema,
  slotsSchema,
  suggestionsQuerySchema,
} from "@risu/shared/mealPlan";
import { addRecipeSchema, checkItemsSchema, manualItemPatchSchema, manualItemSchema, recipeServingsSchema, restoreSchema } from "@risu/shared/shopping";
import { z } from "zod";
import { tagged } from "../routeDoc";
import { anyObject, named, recipeSummarySchema } from "../schemas";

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
const staples = named("Staples", z.object({ foodIds: z.array(z.string()), household: z.boolean().describe("The list belongs to your household") }));
const suggestions = named("MealPlanSuggestions", z.object({
  suggestions: z.array(z.object({ recipe: recipeSummarySchema, shared: z.array(z.string()), days: z.array(z.string()), toBuy: z.number().int() })),
}));

export const kitchenRoutes = [
  shopping.get("/api/v1/shopping-list", "Get the shopping list", "session", { description: "Your list, or the household's while you are in one.", response: shoppingList }),
  shopping.post("/api/v1/shopping-list/recipes", "Add a recipe's ingredients", "session", { description: "All of them replace the recipe's earlier group. With `ingredientIds` only those lines are added, to its group when it has one; an id the recipe does not have answers 400.", body: addRecipeSchema, response: shoppingList, status: 201 }),
  shopping.patch("/api/v1/shopping-list/recipes/:id", "Change the servings of a recipe on the list", "session", { body: recipeServingsSchema, response: shoppingList }),
  shopping.delete("/api/v1/shopping-list/recipes/:id", "Remove a recipe from the list", "session", { response: removal }),
  shopping.post("/api/v1/shopping-list/items", "Add an item by hand", "session", { body: manualItemSchema, response: shoppingList, status: 201 }),
  shopping.post("/api/v1/shopping-list/items/check", "Check or uncheck items", "session", { body: checkItemsSchema, response: shoppingList }),
  shopping.patch("/api/v1/shopping-list/items/:id", "Edit a manual item", "session", { body: manualItemPatchSchema, response: shoppingList }),
  shopping.delete("/api/v1/shopping-list/items/:id", "Remove an item", "session", { response: removal }),
  shopping.post("/api/v1/shopping-list/clear-checked", "Remove all checked items", "session", { response: removal }),
  shopping.post("/api/v1/shopping-list/clear", "Empty the list", "session", { response: removal }),
  shopping.post("/api/v1/shopping-list/restore", "Put back what a removal returned (undo)", "session", { body: restoreSchema, response: shoppingList }),
  shopping.get("/api/v1/staples", "Get what is always at home", "session", { description: "Your household's list while you are in one, else your own; a default set of basics until it is changed.", response: staples }),
  shopping.put("/api/v1/staples", "Set what is always at home", "session", { description: "Replaces the list; food ids the food list does not have are dropped.", body: staplesInputSchema, response: staples }),
  plan.get("/api/v1/meal-plan", "Get the plan for a date range", "session", { query: rangeQuerySchema, response: anyObject }),
  plan.get("/api/v1/meal-plan/suggestions", "Recipes that use what you buy for the days before a slot", "session", {
    description: "Up to 3 recipes the plan may pick and you may read that share fresh foods with the recipes planned from today up to the day before `date`, best first, as summaries.",
    query: suggestionsQuerySchema,
    response: suggestions,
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
  plan.post("/api/v1/meal-plan/shopping-list", "Add the recipes of a date range to the shopping list", "session", { body: planToListSchema, response: anyObject }),
  plan.get("/api/v1/calendar/:file", "iCalendar feed of the meal plan", "none", {
    rateLimited: true,
    description: "`:file` is `<token>.ics`. The token is the secret; answers `304` when the feed did not change.",
    contentType: "text/calendar",
  }),
];
