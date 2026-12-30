import type { ServiceCtx } from "../../context";
import type { Db, Tx } from "../../db/connection";
import type { MealPlanEntryRow, PlannedRecipeRow } from "../../db/schema";
import { eq } from "drizzle-orm";
import { mealPlanEntries } from "../../db/schema";
import { CodedHttpException } from "../http/errors";
import { markPlanChanged } from "./planEvents";
import { restoreCopy } from "./plannedCopies";
import { planFor } from "./plans";

interface AddedMeals {
  planId: string;
  userId: string;
  added: { addedId: string; before: MealPlanEntryRow | null }[];
  /** Those the replaced entries used */
  copies: PlannedRecipeRow[];
}

/** Undo is offered right after adding, so nothing is lost with a restart but that offer */
const kept = new WeakMap<Db, Map<string, AddedMeals & { expiresAt: number }>>();
const keptFor = 30 * 60 * 1000;
const maxKept = 200;
const maxKeptEach = 10;

export function keepForUndo(db: Db, meals: AddedMeals, now = Date.now()): string {
  const store = kept.get(db) ?? new Map<string, AddedMeals & { expiresAt: number }>();
  kept.set(db, store);
  for (const [id, { expiresAt }] of store) {
    // Oldest first
    if (expiresAt > now && store.size < maxKept) break;
    store.delete(id);
  }
  const own = [...store].filter(([, { userId }]) => userId === meals.userId);
  if (own.length >= maxKeptEach) store.delete(own[0][0]);
  const undoId = crypto.randomUUID();
  store.set(undoId, { ...meals, expiresAt: now + keptFor });
  return undoId;
}

/** Only where the added meal is still as it was added */
function restore(tx: Tx, { added, copies }: AddedMeals): void {
  const copyIds = new Map<string, string>();
  for (const { addedId, before } of added) {
    const current = tx.select().from(mealPlanEntries).where(eq(mealPlanEntries.id, addedId)).get();
    if (!current || current.touched || current.cleared || current.sourceType !== "manual") continue;
    tx.delete(mealPlanEntries).where(eq(mealPlanEntries.id, addedId)).run();
    if (!before) continue;
    const copy = copies.find(({ id }) => id === before.plannedRecipeId);
    if (copy && !copyIds.has(copy.id)) copyIds.set(copy.id, restoreCopy(tx, copy));
    // A new `updatedAt`, so that calendars take the old meal back
    tx.insert(mealPlanEntries).values({ ...before, plannedRecipeId: copy ? copyIds.get(copy.id)! : null, updatedAt: new Date() }).run();
  }
}

/** Once, by the person who added them */
export function undoMeals(ctx: ServiceCtx, userId: string, undoId: string, now = Date.now()): void {
  const store = kept.get(ctx.db);
  const meals = store?.get(undoId);
  const plan = planFor(ctx, userId);
  if (!meals || meals.userId !== userId || meals.planId !== plan.id || meals.expiresAt <= now) {
    throw new CodedHttpException(404, "not_found", "This can no longer be undone");
  }
  store!.delete(undoId);
  ctx.db.transaction((tx) => restore(tx, meals));
  markPlanChanged(ctx, plan);
}
