import type { ServiceCtx } from "../../context";
import type { ActiveOwner } from "../households/activeOwner";
import { eq, sql } from "drizzle-orm";
import { mealPlans } from "../../db/schema";
import { topicOfOwner } from "../households/activeOwner";
import { emitMealPlanChanged } from "../webhooks/events";

/** Counts the plan's version up, tells the devices of everyone who uses it (the household, or the one user) to reload and queues the webhooks */
export function markPlanChanged(ctx: ServiceCtx, plan: ActiveOwner & { id: string }): number {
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
