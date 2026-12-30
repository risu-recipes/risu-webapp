import type { AiActionFacts, AiActionItem, AiActionPlace, AiActionTool } from "@risu/shared/aiActions";
import type { EntryInput, EntryPatch, MealPlanView, PlanToListInput } from "@risu/shared/mealPlan";
import type { RecipeInput } from "@risu/shared/recipe";
import type { addRecipeSchema, checkItemsSchema, manualItemPatchSchema, manualItemSchema, ShoppingItem } from "@risu/shared/shopping";
import type { z } from "zod";
import type { ServiceCtx } from "../../../context";
import { manualItemPatchSchema as patchSchema } from "@risu/shared/shopping";
import { scaledAmount } from "@risu/shared/shoppingMerge";
import { CodedHttpException } from "../../http/errors";
import { getPlanView, recipeForPlan, viewEntry } from "../../mealPlan/entries";
import { assertSlot, planFor } from "../../mealPlan/plans";
import { rangeForShoppingList } from "../../mealPlan/toShoppingList";
import { cookedTime } from "../../recipes/cooked";
import { readableRow } from "../../recipes/recipeRows";
import { getShoppingList } from "../../shopping/shoppingList";

interface ById {
  id: string;
}

interface ActionInputs {
  add_shopping_items: { items: z.output<typeof manualItemSchema>[] };
  update_shopping_item: ById & z.output<typeof manualItemPatchSchema>;
  set_shopping_items_checked: z.output<typeof checkItemsSchema>;
  delete_shopping_item: ById;
  remove_recipe_from_shopping_list: ById;
  add_recipe_to_shopping_list: z.output<typeof addRecipeSchema>;
  add_meal_plan_to_shopping_list: PlanToListInput;
  add_meal_plan_entry: EntryInput;
  move_meal_plan_entry: ById & Pick<EntryPatch, "date" | "slotId">;
  delete_meal_plan_entry: ById;
  mark_cooked: ById & { cookedAt?: string };
}

type Facts<T extends AiActionTool> = Extract<AiActionFacts, { tool: T }>;
type FactsOf = { [T in AiActionTool]: (ctx: ServiceCtx, userId: string, input: ActionInputs[T]) => Omit<Facts<T>, "tool"> };

const notFound = (what: string) => new CodedHttpException(404, "not_found", `${what} not found`);

const toItem = ({ name, amount, unit }: Pick<ShoppingItem, "name" | "amount" | "unit">): AiActionItem => ({ name, amount, unit });

const toMakes = ({ amount, unit }: RecipeInput["amountsTo"]) => ({ amount, unit });

/** With the amounts the list shows */
function itemsById(ctx: ServiceCtx, userId: string, ids: string[]): ShoppingItem[] {
  const { recipes, manual } = getShoppingList(ctx, userId);
  const items = new Map([...manual, ...recipes.flatMap(({ items, amountMultiplier }) => items.map((item) => ({ ...item, amount: scaledAmount(item, amountMultiplier) })))].map((item) => [item.id, item]));
  return ids.map((id) => {
    const item = items.get(id);
    if (!item) throw notFound("Item");
    return item;
  });
}

function placeIn({ plan }: MealPlanView, date: string, slotId: string): AiActionPlace {
  const slot = plan.slots.find(({ id }) => id === slotId);
  if (!slot) throw notFound("Slot");
  return { date, slot: { name: slot.name, key: slot.key } };
}

/** The title of the meal there */
const plannedAt = ({ entries }: MealPlanView, date: string, slotId: string): string | null => entries.find((entry) => entry.date === date && entry.slotId === slotId)?.title ?? null;

const factsOf: FactsOf = {
  add_shopping_items: (_ctx, _userId, { items }) => ({ items: items.map(toItem) }),
  update_shopping_item: (ctx, userId, { id, ...patch }) => {
    const [item] = itemsById(ctx, userId, [id]);
    if (item!.listRecipeId !== null) {
      throw new CodedHttpException(400, "validation_failed", "An ingredient of a recipe cannot be changed");
    }
    return { before: toItem(item!), after: toItem({ ...item!, ...patchSchema.parse(patch) }) };
  },
  set_shopping_items_checked: (ctx, userId, { ids, checked }) => ({ items: itemsById(ctx, userId, ids).map(toItem), checked }),
  delete_shopping_item: (ctx, userId, { id }) => ({ item: toItem(itemsById(ctx, userId, [id])[0]!) }),
  remove_recipe_from_shopping_list: (ctx, userId, { id }) => {
    const group = getShoppingList(ctx, userId).recipes.find((recipe) => recipe.id === id);
    if (!group) throw notFound("Recipe on the list");
    return { title: group.recipeTitle };
  },
  add_recipe_to_shopping_list: (ctx, userId, { recipeId, amountMultiplier }) => {
    const { title, amountsTo } = readableRow(ctx, { id: userId }, recipeId);
    return { title, makes: toMakes(amountsTo), amountMultiplier, isOnList: getShoppingList(ctx, userId).recipes.some((group) => group.recipeId === recipeId) };
  },
  add_meal_plan_to_shopping_list: (ctx, userId, input) => {
    const recipes = rangeForShoppingList(ctx, userId, input).items.map(({ recipe: { title, amountsTo }, amountMultiplier }) => ({ title, makes: toMakes(amountsTo), amountMultiplier }));
    if (recipes.length === 0) {
      throw new CodedHttpException(409, "conflict", "No recipe is planned on these days that is not on the list already");
    }
    return { from: input.from, to: input.to, recipes };
  },
  add_meal_plan_entry: (ctx, userId, { date, slotId, recipeId, title = "", servings }) => {
    const plan = planFor(ctx, userId);
    assertSlot(ctx.db, plan.id, slotId);
    const day = getPlanView(ctx, userId, date, date);
    return { title: recipeId ? recipeForPlan(ctx, plan, userId, recipeId).title : title, servings, to: placeIn(day, date, slotId), replaces: plannedAt(day, date, slotId) };
  },
  move_meal_plan_entry: (ctx, userId, { id, ...target }) => {
    const entry = viewEntry(ctx, userId, id);
    const { date, slotId } = { ...entry, ...target };
    if (date === entry.date && slotId === entry.slotId) {
      throw new CodedHttpException(409, "conflict", "The meal is there already");
    }
    const day = getPlanView(ctx, userId, date, date);
    return { title: entry.title, from: placeIn(day, entry.date, entry.slotId), to: placeIn(day, date, slotId), swapsWith: plannedAt(day, date, slotId) };
  },
  delete_meal_plan_entry: (ctx, userId, { id }) => {
    const { title, date, slotId } = viewEntry(ctx, userId, id);
    return { title, from: placeIn(getPlanView(ctx, userId, date, date), date, slotId) };
  },
  mark_cooked: (ctx, userId, { id, cookedAt }) => ({ title: readableRow(ctx, { id: userId }, id).title, cookedAt: cookedAt ? cookedTime(cookedAt).toISOString() : null }),
};

/** Throws when the change is not possible. `input` has to be checked by the tool's schema */
export function actionFacts(ctx: ServiceCtx, userId: string, tool: AiActionTool, input: Record<string, unknown>): AiActionFacts {
  const describe = factsOf[tool] as (ctx: ServiceCtx, userId: string, input: unknown) => object;
  return { tool, ...describe(ctx, userId, input) } as AiActionFacts;
}
