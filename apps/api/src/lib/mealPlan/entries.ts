import type { EntryInput, EntryPatch, MealPlanEntry, MealPlanView } from "@risu/shared/mealPlan";
import type { ServiceCtx } from "../../context";
import type { Db } from "../../db/connection";
import type { MealPlanEntryRow, MealPlanRow, RecipeRow } from "../../db/schema";
import { shownName } from "@risu/shared/user";
import { and, asc, between, eq, inArray } from "drizzle-orm";
import { mealPlanEntries, recipes, user as userTable } from "../../db/schema";
import { CodedHttpException } from "../http/errors";
import { canRead, readerFor } from "../recipes/permissions";
import { imageInfoFor } from "../recipes/recipeImages";
import { linksFor } from "../recipes/recipeLinks";
import { readableRow } from "../recipes/recipeRows";
import { linkableUsername, ownerColumns } from "../users/owners";
import { markPlanChanged } from "./planEvents";
import { pickForSlot } from "./planFill";
import { memberIdsOf, planFor, slotsOf, toPlanInfo } from "./plans";
import { fillRulesOf, loadCandidates } from "./pool";

type Tx = Pick<Db, "select" | "insert" | "update" | "delete">;

const notFound = (what: string) => new CodedHttpException(404, "not_found", `${what} not found`);

function addedByOf(person: { id: string; name: string; username: string; displayName: string | null } | undefined): MealPlanEntry["addedBy"] {
  return person ? { userId: person.id, displayName: shownName(person), username: linkableUsername(person) } : null;
}

/** Entries with the live facts of their recipes, as one viewer may see them */
function toEntries(ctx: ServiceCtx, viewerId: string, rows: MealPlanEntryRow[]): MealPlanEntry[] {
  const recipeIds = [...new Set(rows.flatMap((row) => (row.recipeId ? [row.recipeId] : [])))];
  const found = new Map<string, RecipeRow>(recipeIds.length === 0 ? [] : ctx.db.select().from(recipes).where(inArray(recipes.id, recipeIds)).all().map((row) => [row.id, row]));
  const images = imageInfoFor(ctx.db, recipeIds);
  const links = linksFor(ctx.db, { id: viewerId }, recipeIds);
  const userIds = [...new Set(rows.flatMap((row) => (row.addedBy ? [row.addedBy] : [])))];
  const people = new Map(userIds.length === 0 ? [] : ctx.db.select(ownerColumns).from(userTable).where(inArray(userTable.id, userIds)).all().map((row) => [row.id, row]));
  const canRead = readerFor(ctx, { id: viewerId });
  return rows.map((row) => {
    const recipe = row.recipeId ? found.get(row.recipeId) : undefined;
    const readable = recipe !== undefined && canRead(recipe);
    const image = row.recipeId ? images.get(row.recipeId) : undefined;
    return {
      id: row.id,
      date: row.date,
      slotId: row.slotId,
      title: readable ? recipe.title : row.title,
      recipeId: row.recipeId,
      available: row.recipeId === null || readable,
      recipe: readable
        ? { title: recipe.title, totalTime: recipe.prepTime + recipe.cookingTime, difficulty: recipe.difficulty, servings: recipe.amountsTo.amount, hasCover: image?.hasCover ?? false, imageVersion: image?.imageVersion ?? 0, categoryIds: links.get(recipe.id)?.categoryIds ?? [] }
        : null,
      servings: row.servings,
      note: row.note,
      source: { type: row.sourceType, ruleId: row.ruleId, ruleName: row.ruleName },
      addedBy: addedByOf(row.addedBy ? people.get(row.addedBy) : undefined),
    };
  });
}

/** Rows in a range, cleared markers excluded, in date and slot order */
export function entryRowsIn(db: Tx, plan: MealPlanRow, from: string, to: string): MealPlanEntryRow[] {
  const order = new Map(slotsOf(db, plan.id).map((slot) => [slot.id, slot.position]));
  return db
    .select()
    .from(mealPlanEntries)
    .where(and(eq(mealPlanEntries.planId, plan.id), between(mealPlanEntries.date, from, to), eq(mealPlanEntries.cleared, false)))
    .orderBy(asc(mealPlanEntries.date))
    .all()
    .sort((a, b) => a.date.localeCompare(b.date) || (order.get(a.slotId) ?? 0) - (order.get(b.slotId) ?? 0));
}

export function entriesIn(ctx: ServiceCtx, viewerId: string, plan: MealPlanRow, from: string, to: string): MealPlanEntry[] {
  return toEntries(ctx, viewerId, entryRowsIn(ctx.db, plan, from, to));
}

export function getPlanView(ctx: ServiceCtx, userId: string, from: string, to: string): MealPlanView {
  const plan = planFor(ctx, userId);
  return { plan: toPlanInfo(ctx, plan), from, to, entries: entriesIn(ctx, userId, plan, from, to) };
}

function assertSlot(db: Tx, plan: MealPlanRow, slotId: string): void {
  if (!slotsOf(db, plan.id).some((slot) => slot.id === slotId)) {
    throw new CodedHttpException(400, "validation_failed", "Unknown slot");
  }
}

/** A recipe in a shared plan must be readable by every member (404 for the adder, 400 for the others), not just the adder */
function recipeForPlan(ctx: ServiceCtx, plan: MealPlanRow, userId: string, recipeId: string): RecipeRow {
  const row = readableRow(ctx, { id: userId }, recipeId);
  if (memberIdsOf(ctx.db, plan).some((memberId) => !canRead(ctx, { id: memberId }, row))) {
    throw new CodedHttpException(400, "recipe_not_shared", "Everyone in the household must be able to see this recipe");
  }
  return row;
}

function findEntry(db: Tx, plan: MealPlanRow, id: string): MealPlanEntryRow {
  const row = db.select().from(mealPlanEntries).where(and(eq(mealPlanEntries.id, id), eq(mealPlanEntries.planId, plan.id))).get();
  if (!row || row.cleared) {
    throw notFound("Entry");
  }
  return row;
}

const contentOf = (ctx: ServiceCtx, plan: MealPlanRow, userId: string, input: { recipeId?: string; title?: string }) => {
  if (input.recipeId !== undefined) {
    const recipe = recipeForPlan(ctx, plan, userId, input.recipeId);
    return { recipeId: recipe.id, title: recipe.title };
  }
  return { recipeId: null, title: input.title as string };
};

/** What a slot holds when nobody has put anything in it, or somebody emptied it on purpose */
const emptied = { cleared: true, recipeId: null, title: "", servings: null, note: "", sourceType: "manual" as const, ruleId: null, ruleName: null, addedBy: null };

/** Puts a recipe or text into a slot, replacing what is there (a recipe, a text, or the mark of an emptied slot) */
export function addEntry(ctx: ServiceCtx, userId: string, input: EntryInput): MealPlanEntry {
  const plan = planFor(ctx, userId);
  assertSlot(ctx.db, plan, input.slotId);
  const content = contentOf(ctx, plan, userId, input);
  const row = ctx.db.transaction((tx) => {
    tx.delete(mealPlanEntries).where(and(eq(mealPlanEntries.planId, plan.id), eq(mealPlanEntries.date, input.date), eq(mealPlanEntries.slotId, input.slotId))).run();
    return tx
      .insert(mealPlanEntries)
      .values({ planId: plan.id, date: input.date, slotId: input.slotId, ...content, servings: input.servings, note: input.note, sourceType: "manual", addedBy: userId })
      .returning()
      .get();
  });
  markPlanChanged(ctx, plan);
  return toEntries(ctx, userId, [row])[0];
}

/** Moves an entry into another slot. What is there goes to the old place (swap), an emptied mark too */
function moveEntry(tx: Tx, plan: MealPlanRow, entry: MealPlanEntryRow, date: string, slotId: string): void {
  if (entry.date === date && entry.slotId === slotId) {
    return;
  }
  const target = tx.select().from(mealPlanEntries).where(and(eq(mealPlanEntries.planId, plan.id), eq(mealPlanEntries.date, date), eq(mealPlanEntries.slotId, slotId))).get();
  if (target) {
    tx.delete(mealPlanEntries).where(eq(mealPlanEntries.id, target.id)).run();
  }
  tx.update(mealPlanEntries).set({ date, slotId, touched: true }).where(eq(mealPlanEntries.id, entry.id)).run();
  // The old place never goes back to "free": rules would refill it right after the move
  if (target && !target.cleared) {
    tx.insert(mealPlanEntries).values({ ...target, date: entry.date, slotId: entry.slotId, touched: true, updatedAt: new Date() }).run();
  } else {
    tx.insert(mealPlanEntries).values({ planId: plan.id, date: entry.date, slotId: entry.slotId, ...emptied }).run();
  }
}

export function patchEntry(ctx: ServiceCtx, userId: string, id: string, patch: EntryPatch): MealPlanEntry {
  const plan = planFor(ctx, userId);
  const entry = findEntry(ctx.db, plan, id);
  if (patch.slotId !== undefined) {
    assertSlot(ctx.db, plan, patch.slotId);
  }
  const content = patch.recipeId !== undefined || patch.title !== undefined ? { ...contentOf(ctx, plan, userId, patch), sourceType: "manual" as const, ruleId: null, ruleName: null, addedBy: userId } : {};
  ctx.db.transaction((tx) => {
    const fields = {
      ...content,
      ...(patch.servings !== undefined ? { servings: patch.servings } : {}),
      ...(patch.note !== undefined ? { note: patch.note } : {}),
    };
    if (Object.keys(fields).length > 0) {
      tx.update(mealPlanEntries).set({ ...fields, touched: true }).where(eq(mealPlanEntries.id, id)).run();
    }
    moveEntry(tx, plan, entry, patch.date ?? entry.date, patch.slotId ?? entry.slotId);
  });
  markPlanChanged(ctx, plan);
  return toEntries(ctx, userId, [findEntry(ctx.db, plan, id)])[0];
}

/** Empties the slot; the mark stays so the daily fill does not refill it the next night. Idempotent */
export function clearEntry(ctx: ServiceCtx, userId: string, id: string): void {
  const plan = planFor(ctx, userId);
  const row = ctx.db.select().from(mealPlanEntries).where(and(eq(mealPlanEntries.id, id), eq(mealPlanEntries.planId, plan.id))).get();
  if (!row) {
    throw notFound("Entry");
  }
  if (row.cleared) {
    return;
  }
  ctx.db.update(mealPlanEntries).set(emptied).where(eq(mealPlanEntries.id, id)).run();
  markPlanChanged(ctx, plan);
}

/** Picks another recipe for the slot from what the rules for it match (not the current one); 409 when there is none */
export function rerollEntry(ctx: ServiceCtx, userId: string, id: string, random: () => number = Math.random): MealPlanEntry {
  const plan = planFor(ctx, userId);
  const entry = findEntry(ctx.db, plan, id);
  const planned = ctx.db
    .select({ id: mealPlanEntries.id, date: mealPlanEntries.date, recipeId: mealPlanEntries.recipeId })
    .from(mealPlanEntries)
    .where(eq(mealPlanEntries.planId, plan.id))
    .all()
    .flatMap((row) => (row.recipeId && row.id !== entry.id ? [{ date: row.date, recipeId: row.recipeId }] : []));
  const pick = pickForSlot({ rules: fillRulesOf(ctx, plan.id), slotId: entry.slotId, date: entry.date, candidates: loadCandidates(ctx, plan), planned, random, exclude: entry.recipeId ?? undefined });
  if (!pick) {
    throw new CodedHttpException(409, "conflict", "No other recipe matches the rules for this slot");
  }
  const title = ctx.db.select({ title: recipes.title }).from(recipes).where(eq(recipes.id, pick.recipeId)).get()!.title;
  ctx.db
    .update(mealPlanEntries)
    .set({ recipeId: pick.recipeId, title, servings: null, sourceType: "rule", ruleId: pick.rule.id, ruleName: pick.rule.name, addedBy: null, touched: false })
    .where(eq(mealPlanEntries.id, id))
    .run();
  markPlanChanged(ctx, plan);
  return toEntries(ctx, userId, [findEntry(ctx.db, plan, id)])[0];
}
