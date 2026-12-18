import type { AppContext } from "../../context";
import type { MealPlanRow } from "../../db/schema";
import { householdTopic, userTopic } from "@risu/shared/live";
import { mealPlanResource } from "@risu/shared/mealPlan";
import { eq, sql } from "drizzle-orm";
import { mealPlans } from "../../db/schema";
import { emitMealPlanChanged } from "../webhooks/events";

/** Counts the plan's version up, tells the devices of everyone who uses it (the household, or the one user) to reload and queues the webhooks */
export function markPlanChanged(ctx: Pick<AppContext, "db" | "live" | "webhooks">, plan: Pick<MealPlanRow, "id" | "ownerType" | "ownerId">): number {
  const { version } = ctx.db
    .update(mealPlans)
    .set({ version: sql`${mealPlans.version} + 1` })
    .where(eq(mealPlans.id, plan.id))
    .returning({ version: mealPlans.version })
    .get()!;
  const topic = plan.ownerType === "household" ? householdTopic(plan.ownerId) : userTopic(plan.ownerId);
  ctx.live.hub.publish(topic, "changed", { resource: mealPlanResource, version });
  emitMealPlanChanged(ctx, plan);
  return version;
}
