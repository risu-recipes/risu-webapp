import { z } from "zod";
import { mealSlots } from "./category";
import { foodContents } from "./foods/contents";
import { calendarDateSchema } from "./mealPlan";

/** A line of the shopping list; an amount of null is "to taste", or nothing for an own item */
const itemSchema = z.strictObject({ name: z.string(), amount: z.number().nullable(), unit: z.string() });
export type AiActionItem = z.output<typeof itemSchema>;

const placeSchema = z.strictObject({ date: calendarDateSchema, slot: z.strictObject({ name: z.string(), key: z.enum(mealSlots).nullable() }) });
export type AiActionPlace = z.output<typeof placeSchema>;

const portionsSchema = z.strictObject({
  title: z.string(),
  /** What the ingredients are for; an amount of 0 for a recipe that does not say what it makes */
  makes: z.strictObject({ amount: z.number(), unit: z.string() }),
  amountMultiplier: z.number(),
});

/**
 * What a suggested change does, as the server worked it out from what is stored. The person agrees to this, not to
 * the words of the AI. `tool` is the MCP tool that does it
 */
export const aiActionFactsSchema = z.discriminatedUnion("tool", [
  z.strictObject({ tool: z.literal("add_shopping_items"), items: z.array(itemSchema) }),
  z.strictObject({ tool: z.literal("update_shopping_item"), before: itemSchema, after: itemSchema }),
  z.strictObject({ tool: z.literal("set_shopping_items_checked"), items: z.array(itemSchema), checked: z.boolean() }),
  z.strictObject({ tool: z.literal("delete_shopping_item"), item: itemSchema }),
  z.strictObject({ tool: z.literal("remove_recipe_from_shopping_list"), title: z.string() }),
  portionsSchema.extend({
    tool: z.literal("add_recipe_to_shopping_list"),
    /** Its entry on the list is then replaced */
    isOnList: z.boolean(),
  }),
  z.strictObject({
    tool: z.literal("add_meal_plan_to_shopping_list"),
    from: calendarDateSchema,
    to: calendarDateSchema,
    recipes: z.array(portionsSchema),
  }),
  z.strictObject({ tool: z.literal("add_meal_plan_entry"), title: z.string(), servings: z.number().nullable(), to: placeSchema, replaces: z.string().nullable() }),
  z.strictObject({ tool: z.literal("move_meal_plan_entry"), title: z.string(), from: placeSchema, to: placeSchema, swapsWith: z.string().nullable() }),
  z.strictObject({ tool: z.literal("delete_meal_plan_entry"), title: z.string(), from: placeSchema }),
  /** `cookedAt` is null for now */
  z.strictObject({ tool: z.literal("mark_cooked"), title: z.string(), cookedAt: z.iso.datetime().nullable() }),
]);
export type AiActionFacts = z.output<typeof aiActionFactsSchema>;
export type AiActionTool = AiActionFacts["tool"];

/** `POST /api/v1/ai/actions`: a suggested change as it came with the answer. Refused when it would do something else by now */
export const aiActionSchema = z.strictObject({ input: z.record(z.string(), z.unknown()), facts: aiActionFactsSchema });
export type AiAction = z.output<typeof aiActionSchema>;

/** As it comes with the answer of the chat */
export const aiSuggestedActionSchema = aiActionSchema.extend({
  /** What a planned recipe contains that somebody in the household does not eat. Not in `facts`, as those go to the AI provider */
  unsuitable: z.array(z.enum(foodContents)),
});
export type AiSuggestedAction = z.output<typeof aiSuggestedActionSchema>;
