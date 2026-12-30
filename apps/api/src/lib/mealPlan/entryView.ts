import type { MealPlanEntry } from "@risu/shared/mealPlan";
import type { ServiceCtx } from "../../context";
import type { MealPlanEntryRow, MealPlanRow, PlannedRecipeRow } from "../../db/schema";
import type { OwnerRow } from "../users/owners";
import { centredPosition } from "@risu/shared/image";
import { shownName } from "@risu/shared/user";
import { localCategories } from "../communities/peerRecipeView";
import { readerFor } from "../permissions/reader";
import { ownCopiesOf } from "../recipes/ownCopies";
import { imageInfoFor } from "../recipes/recipeImages";
import { linksFor } from "../recipes/recipeLinks";
import { recipeRowsById } from "../recipes/recipeRows";
import { linkableUsername, ownersById } from "../users/owners";
import { copiesById, coverThumbOf } from "./plannedCopies";
import { unsuitableInPlan } from "./unsuitable";

function addedByOf(person: OwnerRow | undefined): MealPlanEntry["addedBy"] {
  return person ? { userId: person.id, displayName: shownName(person), username: linkableUsername(person) } : null;
}

/** What an entry shows of its recipe. Null for a text and a recipe the viewer cannot read */
type ShownRecipe = Pick<MealPlanEntry, "copy"> & { recipe: NonNullable<MealPlanEntry["recipe"]> };

function shownCopy(row: PlannedRecipeRow, categoriesOf: ReturnType<typeof localCategories>, myCopyOf: ReturnType<typeof ownCopiesOf>): ShownRecipe {
  const { title, prepTime, cookingTime, difficulty, amountsTo, hasCover, coverPosition, imageVersion, categories } = row.recipe;
  return {
    copy: { id: row.id, server: { key: row.peerKey, name: row.peerName }, recipeId: row.recipeId, myCopyId: myCopyOf(row) },
    recipe: { title, totalTime: prepTime + cookingTime, difficulty, servings: amountsTo.amount, hasCover, coverThumbUrl: coverThumbOf(row), coverPosition, imageVersion, categoryIds: categoriesOf.match(categories).categoryIds },
  };
}

function storedRecipesOf(ctx: ServiceCtx, viewer: { id: string }, recipeIds: (string | null)[]): Map<string, ShownRecipe> {
  const found = [...recipeRowsById(ctx.db, recipeIds).values()].filter(readerFor(ctx, viewer));
  const ids = found.map(({ id }) => id);
  const images = imageInfoFor(ctx.db, ids);
  const links = linksFor(ctx.db, viewer, ids);
  return new Map(found.map(({ id, title, prepTime, cookingTime, difficulty, amountsTo }) => {
    const { hasCover = false, coverPosition = centredPosition, imageVersion = 0 } = images.get(id) ?? {};
    return [id, { copy: null, recipe: { title, totalTime: prepTime + cookingTime, difficulty, servings: amountsTo.amount, hasCover, coverThumbUrl: null, coverPosition, imageVersion, categoryIds: links.get(id)?.categoryIds ?? [] } }];
  }));
}

export function toEntries(ctx: ServiceCtx, viewerId: string, plan: MealPlanRow, rows: MealPlanEntryRow[]): MealPlanEntry[] {
  const stored = storedRecipesOf(ctx, { id: viewerId }, rows.map((row) => row.recipeId));
  const copies = copiesById(ctx.db, rows.map((row) => row.plannedRecipeId));
  const categoriesOf = localCategories(ctx.db);
  const myCopyOf = ownCopiesOf(ctx.db, { id: viewerId }, [...copies.values()]);
  const people = ownersById(ctx.db, rows.map((row) => row.addedBy));
  const unsuitableFor = unsuitableInPlan(ctx, plan, [...stored.keys()], copies);
  return rows.map((row) => {
    const copy = row.plannedRecipeId ? copies.get(row.plannedRecipeId) : undefined;
    const shown = copy ? shownCopy(copy, categoriesOf, myCopyOf) : row.recipeId ? stored.get(row.recipeId) : undefined;
    return {
      id: row.id,
      date: row.date,
      slotId: row.slotId,
      title: shown?.recipe.title ?? row.title,
      recipeId: row.recipeId,
      copy: shown?.copy ?? null,
      available: row.recipeId === null || shown !== undefined,
      recipe: shown?.recipe ?? null,
      unsuitableFor: shown ? unsuitableFor(row) : [],
      servings: row.servings,
      note: row.note,
      source: { type: row.sourceType, ruleId: row.ruleId, ruleName: row.ruleName },
      addedBy: addedByOf(row.addedBy ? people.get(row.addedBy) : undefined),
    };
  });
}
