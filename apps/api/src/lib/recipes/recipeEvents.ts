import type { RecipeVisibility } from "@risu/shared/recipe";
import type { ServiceCtx } from "../../context";
import { householdTopic, userTopic } from "@risu/shared/live";
import { foodUsesChanged } from "../foods/recipeFoods";
import { householdIdOf } from "./permissions";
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
  // Only those who could see the recipe hear that it was deleted, so an open page can tell it from one made private
  const payload = { resource: "recipe", id: recipe.id, ...(options.deleted ? { deleted: true } : {}) };
  ctx.live.hub.publish(userTopic(recipe.ownerId), "changed", payload);
  if (visibilities.includes("public")) {
    for (const userId of saversOf(ctx.db, recipe.id)) {
      ctx.live.hub.publish(userTopic(userId), "changed", payload);
    }
  }
  if (visibilities.some((visibility) => visibility !== "private")) {
    const household = householdIdOf(ctx.db, recipe.ownerId);
    if (household) {
      ctx.live.hub.publish(householdTopic(household), "changed", payload);
    }
  }
}
