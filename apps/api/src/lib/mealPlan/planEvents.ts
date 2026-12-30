import type { ServiceCtx } from "../../context";
import type { Writer } from "../../db/connection";
import type { ActiveOwner } from "../households/activeOwner";
import { and, eq, notExists, sql } from "drizzle-orm";
import { mealPlanEntries, mealPlans, plannedRecipes } from "../../db/schema";
import { topicOfOwner } from "../households/activeOwner";
import { emitMealPlanChanged } from "../webhooks/events";

/** Those no meal uses any more */
function dropUnusedCopies(db: Writer, planId: string): void {
  const uses = db.select({ id: mealPlanEntries.id }).from(mealPlanEntries).where(eq(mealPlanEntries.plannedRecipeId, plannedRecipes.id));
  db.delete(plannedRecipes).where(and(eq(plannedRecipes.planId, planId), notExists(uses))).run();
}

/** Call after every change. Also drops copies no meal uses any more, notifies devices and queues webhooks */
export function markPlanChanged(ctx: ServiceCtx, plan: ActiveOwner & { id: string }): number {
  dropUnusedCopies(ctx.db, plan.id);
  const { version } = ctx.db
    .update(mealPlans)
    .set({ version: sql`${mealPlans.version} + 1` })
    .where(eq(mealPlans.id, plan.id))
    .returning({ version: mealPlans.version })
    .get()!;
  ctx.live.hub.publish(topicOfOwner(plan), "changed", { resource: "mealPlan", version });
  emitMealPlanChanged(ctx, plan);
  return version;
}
