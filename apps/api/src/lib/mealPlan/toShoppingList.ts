import type { AddedRecipe, PlanToListInput, PlanToListResult } from "@risu/shared/mealPlan";
import type { ServiceCtx } from "../../context";
import type { MealPlanEntryRow } from "../../db/schema";
import type { ListedRecipe } from "../shopping/shoppingList";
import { maxMultiplier } from "@risu/shared/shopping";
import { readerFor } from "../permissions/reader";
import { refOf } from "../recipes/recipeRef";
import { recipeRowsById } from "../recipes/recipeRows";
import { addRecipes, buyableIngredients, countedEntryIds, getShoppingList } from "../shopping/shoppingList";
import { entryRowsIn } from "./entries";
import { copiesById } from "./plannedCopies";
import { planFor } from "./plans";

/**
 * A recipe planned in the range: the entries the list has not counted yet, and the servings of both kinds of
 * entry
 */
interface PlannedRecipe {
  /** The `recipeId` of the entries, or the id of the plan's copy */
  id: string;
  recipe: ListedRecipe;
  openIds: string[];
  openServings: number;
  countedServings: number;
}

/** A recipe written without servings counts as one: "servings" are then how often its amounts are taken */
const servingsOf = ({ amountsTo }: ListedRecipe): number => amountsTo.amount || 1;

/**
 * A requested number is the total for the whole range, so the servings of entries already counted on the list
 * come off it
 */
function servingsToAdd(planned: PlannedRecipe, wanted: number | undefined): number {
  if (wanted === undefined) {
    return planned.openServings;
  }
  // Rounds away float error
  return Math.max(0, Math.round((wanted - planned.countedServings) * 1e6) / 1e6);
}

interface RangeForList extends Pick<PlanToListResult, "added" | "skipped"> {
  items: { recipe: ListedRecipe; amountMultiplier: number; planEntryIds: string[] }[];
}

/** One scaled group per recipe. Changes nothing yet */
export function rangeForShoppingList(ctx: ServiceCtx, userId: string, input: PlanToListInput): RangeForList {
  const plan = planFor(ctx, userId);
  const rows = entryRowsIn(ctx.db, plan, input.from, input.to);
  const found = recipeRowsById(ctx.db, rows.map((row) => row.recipeId));
  const overrides = new Map(input.servings.map((entry) => [entry.recipeId, entry.servings]));
  const counted = countedEntryIds(ctx, userId);
  const canRead = readerFor(ctx, { id: userId });
  const copies = copiesById(ctx.db, rows.map((row) => row.plannedRecipeId));
  const recipeOf = (row: MealPlanEntryRow): ListedRecipe | undefined => {
    const copy = row.plannedRecipeId ? copies.get(row.plannedRecipeId) : undefined;
    if (copy) return { ...copy.recipe, id: refOf(copy.recipeId, copy.peerKey) };
    const recipe = row.recipeId ? found.get(row.recipeId) : undefined;
    return recipe && canRead(recipe) ? recipe : undefined;
  };

  const planned = new Map<string, PlannedRecipe>();
  for (const row of rows) {
    const recipe = recipeOf(row);
    if (recipe) {
      const sofar = planned.get(recipe.id) ?? { openIds: [], openServings: 0, countedServings: 0 };
      const servings = row.servings ?? servingsOf(recipe);
      const isCounted = counted.get(recipe.id)?.has(row.id) ?? false;
      planned.set(recipe.id, {
        id: (row.recipeId ?? row.plannedRecipeId)!,
        recipe,
        openIds: isCounted ? sofar.openIds : [...sofar.openIds, row.id],
        openServings: sofar.openServings + (isCounted ? 0 : servings),
        countedServings: sofar.countedServings + (isCounted ? servings : 0),
      });
    }
  }

  const items = [...planned.values()].flatMap((entries) => {
    const { id, recipe, openIds } = entries;
    const servings = servingsToAdd(entries, overrides.get(id));
    if (openIds.length === 0 && servings === 0) {
      return [];
    }
    // 0 if already covered: the group only records the entries
    const amountMultiplier = Math.min(maxMultiplier, servings / servingsOf(recipe));
    return [{ id, recipe, servings, amountMultiplier, planEntryIds: openIds }];
  });
  const covered = new Set(items.filter((item) => item.amountMultiplier === 0).map((item) => item.recipe.id));

  const skipped: PlanToListResult["skipped"] = [];
  for (const row of rows) {
    const recipe = recipeOf(row);
    const reason = row.recipeId === null && !recipe ? "manual" : !recipe ? "unavailable" : counted.get(recipe.id)?.has(row.id) || covered.has(recipe.id) ? "counted" : undefined;
    if (reason) {
      skipped.push({ entryId: row.id, date: row.date, title: row.title, reason });
    }
  }

  const added: AddedRecipe[] = items
    .filter((item) => item.amountMultiplier > 0)
    .map(({ id, recipe, servings, amountMultiplier }) => ({
      recipeId: id,
      title: recipe.title,
      servings,
      amountMultiplier,
      ingredientCount: buyableIngredients(recipe).length,
    }));
  return { items, added, skipped };
}

/** Groups remember counted entries, so overlaps add only new ones and keep ticks */
export function addRangeToShoppingList(ctx: ServiceCtx, userId: string, input: PlanToListInput): PlanToListResult {
  const { items, added, skipped } = rangeForShoppingList(ctx, userId, input);
  const list = items.length > 0 ? addRecipes(ctx, userId, items, { merge: true }) : getShoppingList(ctx, userId);
  return { list, added, skipped };
}
