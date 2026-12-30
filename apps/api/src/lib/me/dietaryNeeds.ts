import type { DietaryNeeds } from "@risu/shared/foods/dietaryNeeds";
import type { ServiceCtx } from "../../context";
import { eq } from "drizzle-orm";
import { dietaryNeeds, mealPlans } from "../../db/schema";
import { activeOwnerOf, ownedBy } from "../households/activeOwner";
import { publishHouseholdChanged } from "../households/householdEvents";
import { householdIdOf } from "../households/membership";
import { markPlanChanged } from "../mealPlan/planEvents";

/** The plan says whom its meals do not suit, so it changes too */
export function setDietaryNeeds(ctx: ServiceCtx, userId: string, needs: DietaryNeeds): DietaryNeeds {
  const { db } = ctx;
  if (needs.diet === null && needs.avoids.length === 0) {
    db.delete(dietaryNeeds).where(eq(dietaryNeeds.userId, userId)).run();
  } else {
    const values = { ...needs, updatedAt: new Date() };
    db.insert(dietaryNeeds).values({ userId, ...values }).onConflictDoUpdate({ target: dietaryNeeds.userId, set: values }).run();
  }
  const householdId = householdIdOf(db, userId);
  if (householdId) publishHouseholdChanged(ctx, householdId);
  const plan = db.select().from(mealPlans).where(ownedBy(mealPlans, activeOwnerOf(db, userId))).get();
  if (plan) markPlanChanged(ctx, plan);
  return needs;
}
