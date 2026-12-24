import type { RecipeVisibility } from "@risu/shared/recipe";
import type { ServiceCtx } from "../../context";
import { foodUsesChanged } from "../foods/recipeFoods";
import { householdIdOf } from "../households/membership";
import { tellDevices } from "../live/tellDevices";
import { saversOf } from "./saved";

/**
 * Tells open devices to reload a recipe: the owner's, and the owner's household when the recipe was
 * or is now visible to it (`visibilities`: before and after a change, so it also disappears there), and
 * the people who saved it when it was or is now public (they must not learn when a recipe they cannot
 * read is edited).
 */
export function publishRecipeChanged(ctx: ServiceCtx, recipe: { id: string; ownerId: string }, visibilities: RecipeVisibility[], options: { deleted?: boolean } = {}): void {
  // Every change that devices hear of can change how often a food is used (saved, deleted, made private)
  foodUsesChanged(ctx);
  const savers = visibilities.includes("public") ? saversOf(ctx.db, recipe.id) : [];
  const isShared = visibilities.some((visibility) => visibility !== "private");
  tellDevices(
    ctx,
    { userIds: [recipe.ownerId, ...savers], householdId: isShared ? householdIdOf(ctx.db, recipe.ownerId) : null },
    // Only those who could see the recipe hear that it was deleted, so an open page can tell it from one made private
    { resource: "recipe", id: recipe.id, ...(options.deleted ? { deleted: true } : {}) }
  );
}

/** Tells the owner's devices once that many of their recipes are new: without an id they load everything again */
export function publishRecipesImported(ctx: ServiceCtx, ownerId: string): void {
  foodUsesChanged(ctx);
  tellDevices(ctx, { userIds: [ownerId] }, { resource: "recipe" });
}
