import type { RecipeVisibility } from "@risu/shared/recipe";
import type { ServiceCtx } from "../../context";
import { foodUsesChanged } from "../foods/recipeFoods";
import { householdIdOf, memberIdsOfHousehold } from "../households/membership";
import { tellDevices } from "../live/tellDevices";
import { saversOf, saversOfRecipes } from "./saved";

/**
 * Tells open devices to reload a recipe: the owner's, and the owner's household when the recipe was
 * or is now visible to it (`visibilities`: before and after a change, so it also disappears there), and
 * the people who saved it when it was or is now public (they must not learn when a recipe they cannot
 * read is edited).
 */
export function publishRecipeChanged(ctx: ServiceCtx, recipe: { id: string; ownerId: string }, visibilities: RecipeVisibility[], options: { deleted?: boolean } = {}): void {
  // Every change that devices hear of can change how often a food is used (saved, deleted, made private)
  foodUsesChanged(ctx);
  if (visibilities.includes("public")) {
    ctx.communities.recipesChanged();
  }
  const savers = visibilities.includes("public") ? saversOf(ctx.db, recipe.id) : [];
  const isShared = visibilities.some((visibility) => visibility !== "private");
  tellDevices(
    ctx,
    { userIds: [recipe.ownerId, ...savers], householdId: isShared ? householdIdOf(ctx.db, recipe.ownerId) : null },
    // Only those who could see the recipe hear that it was deleted, so an open page can tell it from one made private
    { resource: "recipe", id: recipe.id, ...(options.deleted ? { deleted: true } : {}) }
  );
}

/** A recipe that changed, and who could see it before and after */
export interface ChangedRecipe {
  id: string;
  visibilities: RecipeVisibility[];
}

/** The people `publishRecipeChanged` would tell about each of the recipes, with the ones they hear of */
function audienceOf(ctx: ServiceCtx, ownerId: string, changed: ChangedRecipe[]): Map<string, string[]> {
  const audience = new Map([[ownerId, changed.map(({ id }) => id)]]);
  const household = householdIdOf(ctx.db, ownerId);
  const shared = changed.filter(({ visibilities }) => visibilities.some((visibility) => visibility !== "private")).map(({ id }) => id);
  if (household && shared.length > 0) {
    for (const memberId of memberIdsOfHousehold(ctx.db, household).filter((id) => id !== ownerId)) {
      audience.set(memberId, shared);
    }
  }
  const published = changed.filter(({ visibilities }) => visibilities.includes("public")).map(({ id }) => id);
  for (const [saverId, saved] of saversOfRecipes(ctx.db, published)) {
    audience.set(saverId, [...new Set([...(audience.get(saverId) ?? []), ...saved])]);
  }
  return audience;
}

/**
 * Like `publishRecipeChanged` for many recipes of one owner: everyone concerned gets one event, not one per recipe. It
 * has no id, so their devices load the list again once.
 */
export function publishRecipesChanged(ctx: ServiceCtx, ownerId: string, changed: ChangedRecipe[], options: { deleted?: boolean } = {}): void {
  if (changed.length === 0) {
    return;
  }
  foodUsesChanged(ctx);
  if (changed.some(({ visibilities }) => visibilities.includes("public"))) {
    ctx.communities.recipesChanged();
  }
  for (const [userId, ids] of audienceOf(ctx, ownerId, changed)) {
    tellDevices(ctx, { userIds: [userId] }, { resource: "recipe", ...(options.deleted ? { deletedIds: ids } : {}) });
  }
}

/** Tells the owner's devices once that many of their recipes are new: without an id they load everything again */
export function publishRecipesImported(ctx: ServiceCtx, ownerId: string): void {
  foodUsesChanged(ctx);
  // The file may have had public ones among them
  ctx.communities.recipesChanged();
  tellDevices(ctx, { userIds: [ownerId] }, { resource: "recipe" });
}
