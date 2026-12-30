import type { CookedElsewhereInput } from "@risu/shared/recipe";
import type { ServiceCtx } from "../../context";
import { and, eq } from "drizzle-orm";
import { cookedElsewhere } from "../../db/schema";
import { summariesByRef } from "../communities/peerSummaries";
import { CodedHttpException } from "../http/errors";
import { titleOfPlannedCopy } from "../mealPlan/plannedCopies";
import { emitCooked } from "../webhooks/events";
import { cookedTime, publishCookedChanged } from "./cooked";
import { refOf } from "./recipeRef";

/** Cooked without a copy in anyone's recipes. Discover shows the recipe, or the viewer's plan has it */
export function logCookedElsewhere(ctx: ServiceCtx, viewer: { id: string }, { serverKey, recipeId, cookedAt }: CookedElsewhereInput): { id: string; cookedAt: string } {
  const ref = refOf(recipeId, serverKey);
  const title = summariesByRef(ctx, viewer, [ref]).get(ref)?.title ?? titleOfPlannedCopy(ctx, viewer, serverKey, recipeId);
  if (title === undefined) throw new CodedHttpException(404, "not_found", "Recipe not found");
  const when = cookedTime(cookedAt);
  const { id } = ctx.db.insert(cookedElsewhere).values({ userId: viewer.id, peerKey: serverKey, recipeId, title, cookedAt: when }).returning().get();
  publishCookedChanged(ctx, viewer.id, ref);
  emitCooked(ctx, viewer.id, { id: recipeId, title, serverKey }, when);
  return { id, cookedAt: when.toISOString() };
}

export function deleteCookedElsewhere(ctx: ServiceCtx, viewer: { id: string }, id: string): void {
  const row = ctx.db.delete(cookedElsewhere).where(and(eq(cookedElsewhere.id, id), eq(cookedElsewhere.userId, viewer.id))).returning().get();
  if (!row) throw new CodedHttpException(404, "not_found", "Entry not found");
  publishCookedChanged(ctx, viewer.id, refOf(row.recipeId, row.peerKey));
}
