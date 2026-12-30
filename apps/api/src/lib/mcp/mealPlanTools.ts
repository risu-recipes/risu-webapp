import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { McpCaller } from "./defineTool";
import { entryInputSchema, entryPatchSchema, fillSchema, matchesQuerySchema, planSettingsSchema, planToListSchema, rangeQuerySchema, ruleInputSchema, rulePreviewSchema, slotsSchema } from "@risu/shared/mealPlan";
import { z } from "zod";
import { addEntry, clearEntry, getPlanView, patchEntry, rerollEntry } from "../mealPlan/entries";
import { fillPlan } from "../mealPlan/fill";
import { matchesFor } from "../mealPlan/matches";
import { updateSettings, updateSlots } from "../mealPlan/plans";
import { createRule, deleteRule, listRules, previewRule, replaceRule } from "../mealPlan/rules";
import { addRangeToShoppingList } from "../mealPlan/toShoppingList";
import { defineTool, idInput, toolResult } from "./defineTool";

const entryId = idInput("The id of the entry, as returned by get_meal_plan");

const moveInput = z
  .object({
    id: entryId,
    date: entryPatchSchema.shape.date.describe("The new date, like 2026-12-16"),
    slotId: entryPatchSchema.shape.slotId.describe("The new slot; ids are in the plan of get_meal_plan"),
  })
  .partial({ date: true, slotId: true })
  .refine((input) => input.date !== undefined || input.slotId !== undefined, "Send a date, a slotId or both");

const detailsInput = z
  .object({
    id: entryId,
    servings: entryPatchSchema.shape.servings.describe("The servings to shop for with this entry; null to follow the recipe's own servings. Left out keeps it as it is"),
    note: entryPatchSchema.shape.note.describe("A short note on the entry (at most 300 characters); an empty text removes it. Left out keeps it as it is"),
  })
  .refine((input) => input.servings !== undefined || input.note !== undefined, "Send servings, a note or both");

const ruleId = idInput("The id of the rule, as returned by list_meal_plan_rules");

const rule = ruleInputSchema.shape;
const ruleFilters = {
  slotIds: rule.slotIds.describe("The slots the rule fills; ids are in the plan of get_meal_plan"),
  weekdays: rule.weekdays.describe("The days of the week it fills: 1 is Monday, 7 is Sunday"),
  categoryIds: rule.categoryIds.describe("Only recipes in one of these categories (ids from list_categories); empty or left out for any category"),
  labelId: rule.labelId.describe("Only recipes with this label (ids from list_labels); null for any"),
  labelScope: rule.labelScope.describe("Whose labels count: household for anyone in the plan, mine for the person who created the rule"),
  maxTotalMinutes: rule.maxTotalMinutes.describe("Longest prep plus cooking time in minutes; null for any"),
  maxDifficulty: rule.maxDifficulty.describe("Highest difficulty from 0 to 5; null for any"),
  noRepeatDays: rule.noRepeatDays.describe("Skip recipes planned within this many days before or after the date; null to allow repeats"),
  notCookedDays: rule.notCookedDays.describe("Skip recipes cooked in the last this many days; null for no limit"),
  diet: rule.diet.describe("Only recipes that fit this diet; null for any. Comes on top of the diets and allergies of everyone in the plan, which always count"),
  avoids: rule.avoids.describe("Only recipes without any of these contents, also on top of everyone's own"),
  ignoreDietaryNeeds: rule.ignoreDietaryNeeds.describe("Whether the rule ignores everyone's diets and allergies and only follows its own diet and avoids; off by default. Ask the user before you switch it on"),
  includeDiscover: rule.includeDiscover.describe("Whether the rule also picks recipes from Discover that nobody in the plan saved, from this server, other servers and recipe sources; off by default. Those from elsewhere have no labels, and some have no time or difficulty: filters for these leave them out"),
};
const ruleName = rule.name.describe("A short name, like \"Quick dinners\"");
const ruleInput = z.strictObject({ name: ruleName, ...ruleFilters });

const planToList = planToListSchema.shape;
const planToListInput = z.strictObject({
  from: planToList.from.describe("The first date, like 2026-12-14"),
  to: planToList.to.describe("The last date, included; at most 61 days after from (62 days in all)"),
  servings: planToList.servings.describe(
    "Per recipe (recipeId, or the copy.id of an entry with a recipe from elsewhere), the total servings to shop for over the whole range instead of the planned ones (each entry counts its own servings or the recipe's). Entries of the range that are on the list already count towards it, so only the rest is added"
  ),
});

export function registerMealPlanTools(server: McpServer, caller: McpCaller): void {
  registerPlanReads(server, caller);
  registerEntryTools(server, caller);
  registerPlanSettingsTools(server, caller);
  registerRuleTools(server, caller);
}

function registerPlanReads(server: McpServer, caller: McpCaller): void {
  const { ctx, user } = caller;

  defineTool(
    server,
    caller,
    "get_meal_plan",
    {
      title: "Get the meal plan",
      description: "Returns your meal plan (your household's while you are in one) for a range of dates, both ends included, at most 62 days: the slots (breakfast, dinner ...) and the entries with their recipe or text. unsuitableFor names who can't eat a planned recipe and what it contains that they avoid.",
      scope: "meal_plan:read",
      input: rangeQuerySchema,
      readOnly: true,
    },
    ({ from, to }) => {
      const view = getPlanView(ctx, user.id, from, to);
      return toolResult(`${view.entries.length} entries from ${from} to ${to}`, { ...view });
    }
  );

  defineTool(
    server,
    caller,
    "list_meal_plan_matches",
    {
      title: "List the recipes that fit a meal plan slot",
      description:
        "Lists the recipes the plan's rules allow for one slot of a day, the ones fill_meal_plan would pick from, without the recipe already there. Recipes that use up fresh ingredients of the days before come first (useUp says which, with food ids, and how many foods are left to buy), then the ones cooked or planned longest ago. total is how many fit in all; none do without a rule for the slot.",
      scope: "meal_plan:read",
      alsoNeeds: ["recipes:read"],
      input: z.object({
        date: matchesQuerySchema.shape.date.describe("The day, like 2026-12-16"),
        slotId: matchesQuerySchema.shape.slotId.describe("The slot; ids are in the plan of get_meal_plan"),
        limit: z.number().int().min(1).max(100).default(20).describe("How many to return"),
      }),
      readOnly: true,
    },
    (input) => {
      const result = matchesFor(ctx, user, input);
      return toolResult(`${result.total} recipes fit, ${result.matches.length} returned`, { ...result });
    }
  );
}

function registerEntryTools(server: McpServer, caller: McpCaller): void {
  const { ctx, user } = caller;

  defineTool(
    server,
    caller,
    "add_meal_plan_entry",
    {
      title: "Add a meal plan entry",
      description:
        "Puts a recipe (recipeId) or a free text (title) into a slot on a date, replacing what the slot holds. Slot ids come from get_meal_plan. " +
        "For a recipe of another server or a source, as in the matches of list_meal_plan_matches, send its server.key as serverKey too: the plan then keeps its own copy (copy in the entry). " +
        "Optionally add servings (what the shopping list starts at; without it the recipe's own servings count) and a note. " +
        "Never plan an existing recipe as text. A household plans only recipes all its members can see: for private ones ask the user once whether to share them, then set their visibility to household with update_recipe and add them. unsuitableFor in the answer names who can't eat it: tell the user.",
      scope: "meal_plan:write",
      input: entryInputSchema,
      readOnly: false,
      destructive: true,
    },
    async (input) => {
      const entry = await addEntry(ctx, user.id, input);
      return toolResult(`Planned ${entry.recipe?.title ?? entry.title} on ${entry.date}`, { ...entry });
    }
  );

  defineTool(
    server,
    caller,
    "move_meal_plan_entry",
    {
      title: "Move a meal plan entry",
      description: "Moves an entry to another date and/or slot. An entry already there swaps places with it.",
      scope: "meal_plan:write",
      input: moveInput,
      readOnly: false,
    },
    async ({ id, ...patch }) => {
      const entry = await patchEntry(ctx, user.id, id, patch);
      return toolResult(`Moved the entry to ${entry.date}`, { ...entry });
    }
  );

  defineTool(
    server,
    caller,
    "update_meal_plan_entry",
    {
      title: "Change the servings or note of a meal plan entry",
      description: "Sets the servings to shop for and/or the note of an entry, which stays where it is. The servings are what add_meal_plan_to_shopping_list uses for the entry.",
      scope: "meal_plan:write",
      input: detailsInput,
      readOnly: false,
    },
    async ({ id, ...details }) => {
      const entry = await patchEntry(ctx, user.id, id, details);
      return toolResult(`Updated the entry on ${entry.date}`, { ...entry });
    }
  );

  defineTool(
    server,
    caller,
    "delete_meal_plan_entry",
    {
      title: "Remove a meal plan entry",
      description: "Empties the slot of an entry. The daily fill leaves it empty; fill_meal_plan fills it again.",
      scope: "meal_plan:write",
      input: z.object({ id: entryId }),
      readOnly: false,
      destructive: true,
    },
    ({ id }) => {
      clearEntry(ctx, user.id, id);
      return toolResult("Removed the entry", { id });
    }
  );

  defineTool(
    server,
    caller,
    "fill_meal_plan",
    {
      title: "Fill the meal plan",
      description: "Fills the empty slots of a range from the plan's rules, also ones that were cleared. Without from and to it fills today and the next days. Entries you or someone else put there are never touched (regenerate only frees the ones the rules filled and nobody edited or moved since).",
      scope: "meal_plan:write",
      input: fillSchema,
      readOnly: false,
      destructive: true,
    },
    async (input) => {
      const result = await fillPlan(ctx, user.id, input);
      return toolResult(`Filled ${result.filled} slots from ${result.from} to ${result.to}`, { ...result });
    }
  );

  defineTool(
    server,
    caller,
    "reroll_meal_plan_entry",
    {
      title: "Pick another recipe for a meal plan entry",
      description: "Replaces the recipe of an entry with another one the plan's rules for that slot and day match (never the current one). Fails when no other recipe matches.",
      scope: "meal_plan:write",
      input: z.object({ id: entryId }),
      readOnly: false,
      destructive: true,
    },
    async ({ id }) => {
      const entry = await rerollEntry(ctx, user.id, id);
      return toolResult(`Planned ${entry.title} instead`, { ...entry });
    }
  );

  defineTool(
    server,
    caller,
    "add_meal_plan_to_shopping_list",
    {
      title: "Put the planned recipes on the shopping list",
      description:
        "Adds every recipe planned between two dates to the shopping list, scaled to the planned servings; a recipe planned twice counts twice and one already on the list gets these servings added. " +
        "`added` says how many servings this call put on the list. Manual texts, recipes that are gone or not readable and entries the list has already come back as skipped.",
      scope: "shopping_list:write",
      alsoNeeds: ["meal_plan:read", "recipes:read"],
      input: planToListInput,
      readOnly: false,
      destructive: true,
    },
    (input) => {
      const result = addRangeToShoppingList(ctx, user.id, planToListSchema.parse(input));
      return toolResult(`Added ${result.added.length} recipes, skipped ${result.skipped.length} entries`, { ...result });
    }
  );
}

function registerPlanSettingsTools(server: McpServer, caller: McpCaller): void {
  const { ctx, user } = caller;

  defineTool(
    server,
    caller,
    "set_meal_plan_slots",
    {
      title: "Set the meal plan slots",
      description:
        "Replaces the plan's slots (breakfast, lunch, dinner ...) with the full list in order. Keep a slot by sending its id (a new name renames it), leave out the id for a new slot. " +
        "Slots left out are deleted with all their entries and taken out of the rules.",
      scope: "meal_plan:write",
      input: z.strictObject({
        slots: slotsSchema.shape.slots.describe("Every slot the plan should have afterwards, in order: { id?, name }; ids are in the plan of get_meal_plan"),
        baseVersion: slotsSchema.shape.baseVersion.describe("The plan version from get_meal_plan; a list that removes slots is refused when the plan changed since"),
      }),
      readOnly: false,
      destructive: true,
    },
    (input) => {
      const plan = updateSlots(ctx, user.id, input);
      return toolResult(`The plan has ${plan.slots.length} slots`, { ...plan });
    }
  );

  defineTool(
    server,
    caller,
    "update_meal_plan_settings",
    {
      title: "Change the meal plan settings",
      description: "Changes how many days the daily fill plans ahead (today included), and whether filling prefers recipes that use up fresh ingredients of the days before. Send at least one field.",
      scope: "meal_plan:write",
      input: z.strictObject({
        fillDays: planSettingsSchema.shape.fillDays.describe("Days the daily fill plans, today included"),
        useUpIngredients: planSettingsSchema.shape.useUpIngredients.describe("Whether filling prefers, among the recipes a rule allows, ones that use fresh ingredients of the days before; on by default"),
      }),
      readOnly: false,
    },
    (input) => {
      const plan = updateSettings(ctx, user.id, planSettingsSchema.parse(input));
      return toolResult(`The daily fill plans ${plan.fillDays} days; using up ingredients is ${plan.useUpIngredients ? "on" : "off"}`, { ...plan });
    }
  );
}

function registerRuleTools(server: McpServer, caller: McpCaller): void {
  const { ctx, user } = caller;

  defineTool(
    server,
    caller,
    "list_meal_plan_rules",
    {
      title: "List the meal plan rules",
      description: "Returns the rules the plan is filled from, each with its filters, how many recipes match them now (matchCount) and whether a category or label it uses was deleted (broken).",
      scope: "meal_plan:read",
      input: z.object({}),
      readOnly: true,
    },
    () => {
      const rules = listRules(ctx, user.id);
      return toolResult(`${rules.length} rules`, { rules });
    }
  );

  defineTool(
    server,
    caller,
    "create_meal_plan_rule",
    {
      title: "Create a meal plan rule",
      description: "Adds a rule that fills slots on chosen weekdays with recipes that pass its filters and suit the diets and allergies of everyone in the plan. Filters left out allow anything. A plan holds at most 30 rules.",
      scope: "meal_plan:write",
      input: ruleInput,
      readOnly: false,
    },
    (input) => {
      const created = createRule(ctx, user.id, input);
      return toolResult(`Created rule "${created.name}" matching ${created.matchCount} recipes`, { ...created });
    }
  );

  defineTool(
    server,
    caller,
    "update_meal_plan_rule",
    {
      title: "Replace a meal plan rule",
      description: "Replaces all settings of a rule: send every field you want to keep, since left out filters go back to allowing anything. Entries it filled stay.",
      scope: "meal_plan:write",
      input: z.strictObject({ id: ruleId, name: ruleName, ...ruleFilters }),
      readOnly: false,
      destructive: true,
    },
    ({ id, ...input }) => {
      const updated = replaceRule(ctx, user.id, id, input);
      return toolResult(`Updated rule "${updated.name}" matching ${updated.matchCount} recipes`, { ...updated });
    }
  );

  defineTool(
    server,
    caller,
    "delete_meal_plan_rule",
    {
      title: "Delete a meal plan rule",
      description: "Deletes a rule. Entries it filled stay in the plan.",
      scope: "meal_plan:write",
      input: z.object({ id: ruleId }),
      readOnly: false,
      destructive: true,
    },
    ({ id }) => {
      deleteRule(ctx, user.id, id);
      return toolResult("Deleted the rule", { id });
    }
  );

  defineTool(
    server,
    caller,
    "preview_meal_plan_rule",
    {
      title: "Count the recipes a rule would match",
      description: "Counts the recipes the filters of a rule match now, without saving anything, to try filters before create_meal_plan_rule. The no-repeat filter is not counted (it depends on the date).",
      scope: "meal_plan:read",
      input: z.strictObject({ name: rulePreviewSchema.shape.name.describe("Optional; not used for the count"), ...ruleFilters }),
      readOnly: true,
    },
    (input) => {
      const preview = previewRule(ctx, user.id, input);
      return toolResult(`${preview.matchCount} recipes match`, { ...preview });
    }
  );
}
