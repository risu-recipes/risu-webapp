import type { EntryInput, EntryPatch, MealPlanEntry, MealPlanView } from "@risu/shared/mealPlan";
import type { ServiceCtx } from "../../context";
import type { Reader, Tx } from "../../db/connection";
import type { MealPlanEntryRow, MealPlanRow, RecipeRow } from "../../db/schema";
import type { OutsideRecipe } from "../recipes/outsideRecipe";
import { and, asc, between, eq } from "drizzle-orm";
import { mealPlanEntries } from "../../db/schema";
import { memberIdsOfOwner } from "../households/activeOwner";
import { CodedHttpException } from "../http/errors";
import { canRead } from "../permissions/reader";
import { readOutsideRecipe } from "../recipes/outsideRecipe";
import { readableRow } from "../recipes/recipeRows";
import { choosePlacements, entryValuesOf } from "./choosePlacements";
import { toEntries } from "./entryView";
import { markPlanChanged } from "./planEvents";
import { rulesFor } from "./planFill";
import { copyOf, keepCopy } from "./plannedCopies";
import { plannedRecipesOf } from "./plannedRecipes";
import { assertSlot, planFor, slotsOf, toPlanInfo } from "./plans";
import { fillRulesOf, loadCandidates, wantsDiscover } from "./pool";

const notFound = (what: string) => new CodedHttpException(404, "not_found", `${what} not found`);

/** Rows in a range, cleared markers excluded, in date and slot order */
export function entryRowsIn(db: Reader, plan: MealPlanRow, from: string, to: string): MealPlanEntryRow[] {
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
  return toEntries(ctx, viewerId, plan, entryRowsIn(ctx.db, plan, from, to));
}

export function getPlanView(ctx: ServiceCtx, userId: string, from: string, to: string): MealPlanView {
  const plan = planFor(ctx, userId);
  return { plan: toPlanInfo(ctx, plan), from, to, entries: entriesIn(ctx, userId, plan, from, to) };
}

/** Every member must be able to read it (404 for the adder, 400 for others) */
export function recipeForPlan(ctx: ServiceCtx, plan: MealPlanRow, userId: string, recipeId: string): RecipeRow {
  const row = readableRow(ctx, { id: userId }, recipeId);
  if (memberIdsOfOwner(ctx.db, plan).some((memberId) => !canRead(ctx, { id: memberId }, row))) {
    throw new CodedHttpException(400, "recipe_not_shared", "Everyone in the household must be able to see this recipe: its visibility has to be household or public");
  }
  return row;
}

function findEntry(db: Reader, plan: MealPlanRow, id: string): MealPlanEntryRow {
  const row = db.select().from(mealPlanEntries).where(and(eq(mealPlanEntries.id, id), eq(mealPlanEntries.planId, plan.id))).get();
  if (!row || row.cleared) {
    throw notFound("Entry");
  }
  return row;
}

export function viewEntry(ctx: ServiceCtx, userId: string, id: string): MealPlanEntry {
  const plan = planFor(ctx, userId);
  return toEntries(ctx, userId, plan, [findEntry(ctx.db, plan, id)])[0];
}

/** Another server may have been asked since `plan` was read: the person may use another household's plan now, or the slot be gone */
export function assertSamePlan(ctx: ServiceCtx, plan: MealPlanRow, userId: string, slotId?: string): void {
  if (planFor(ctx, userId).id !== plan.id) {
    throw new CodedHttpException(409, "plan_changed", "You use another meal plan now; load it again");
  }
  if (slotId !== undefined) {
    assertSlot(ctx.db, plan.id, slotId);
  }
}

type EntryContent = { outside: OutsideRecipe } | { outside: null; recipeId: string | null; title: string };

/** What the plan keeps already can be planned again when its server or source is gone or does not answer */
async function outsideForPlan(ctx: ServiceCtx, plan: MealPlanRow, serverKey: string, recipeId: string): Promise<OutsideRecipe> {
  try {
    return await readOutsideRecipe(ctx, serverKey, recipeId);
  } catch (error) {
    const kept = copyOf(ctx.db, plan.id, serverKey, recipeId);
    if (!kept) throw error;
    return { ...kept, server: { key: kept.peerKey, name: kept.peerName } };
  }
}

async function contentOf(ctx: ServiceCtx, plan: MealPlanRow, userId: string, { recipeId, serverKey, title = "" }: Pick<EntryPatch, "recipeId" | "serverKey" | "title">): Promise<EntryContent> {
  if (recipeId === undefined) return { outside: null, recipeId: null, title };
  if (serverKey !== undefined) return { outside: await outsideForPlan(ctx, plan, serverKey, recipeId) };
  const recipe = recipeForPlan(ctx, plan, userId, recipeId);
  return { outside: null, recipeId: recipe.id, title: recipe.title };
}

/** The columns for it; keeps a copy of a recipe from elsewhere */
const columnsFor = (tx: Tx, plan: MealPlanRow, content: EntryContent) =>
  content.outside
    ? { recipeId: null, plannedRecipeId: keepCopy(tx, plan.id, content.outside), title: content.outside.recipe.title }
    : { recipeId: content.recipeId, plannedRecipeId: null, title: content.title };

/** What a slot holds when nobody has put anything in it, or somebody emptied it on purpose */
const emptied = { cleared: true, recipeId: null, plannedRecipeId: null, title: "", servings: null, note: "", sourceType: "manual" as const, ruleId: null, ruleName: null, addedBy: null };

/** Replaces what is there */
export async function addEntry(ctx: ServiceCtx, userId: string, input: EntryInput): Promise<MealPlanEntry> {
  const plan = planFor(ctx, userId);
  assertSlot(ctx.db, plan.id, input.slotId);
  const content = await contentOf(ctx, plan, userId, input);
  assertSamePlan(ctx, plan, userId, input.slotId);
  const row = ctx.db.transaction((tx) => {
    tx.delete(mealPlanEntries).where(and(eq(mealPlanEntries.planId, plan.id), eq(mealPlanEntries.date, input.date), eq(mealPlanEntries.slotId, input.slotId))).run();
    return tx
      .insert(mealPlanEntries)
      .values({ planId: plan.id, date: input.date, slotId: input.slotId, ...columnsFor(tx, plan, content), servings: input.servings, note: input.note, sourceType: "manual", addedBy: userId })
      .returning()
      .get();
  });
  markPlanChanged(ctx, plan);
  return toEntries(ctx, userId, plan, [row])[0];
}

/** Swaps with what is there, emptied marks too */
function moveEntry(tx: Tx, plan: MealPlanRow, entry: MealPlanEntryRow, date: string, slotId: string): void {
  if (entry.date === date && entry.slotId === slotId) {
    return;
  }
  const target = tx.select().from(mealPlanEntries).where(and(eq(mealPlanEntries.planId, plan.id), eq(mealPlanEntries.date, date), eq(mealPlanEntries.slotId, slotId))).get();
  if (target) {
    tx.delete(mealPlanEntries).where(eq(mealPlanEntries.id, target.id)).run();
  }
  tx.update(mealPlanEntries).set({ date, slotId, touched: true }).where(eq(mealPlanEntries.id, entry.id)).run();
  // Never leave "free", or rules would refill it
  if (target && !target.cleared) {
    tx.insert(mealPlanEntries).values({ ...target, date: entry.date, slotId: entry.slotId, touched: true, updatedAt: new Date() }).run();
  } else {
    tx.insert(mealPlanEntries).values({ planId: plan.id, date: entry.date, slotId: entry.slotId, ...emptied }).run();
  }
}

export async function patchEntry(ctx: ServiceCtx, userId: string, id: string, patch: EntryPatch): Promise<MealPlanEntry> {
  const plan = planFor(ctx, userId);
  findEntry(ctx.db, plan, id);
  if (patch.slotId !== undefined) {
    assertSlot(ctx.db, plan.id, patch.slotId);
  }
  const content = patch.recipeId !== undefined || patch.title !== undefined ? await contentOf(ctx, plan, userId, patch) : undefined;
  assertSamePlan(ctx, plan, userId, patch.slotId);
  ctx.db.transaction((tx) => {
    // It may have changed while another server was asked
    const entry = findEntry(tx, plan, id);
    const fields = {
      ...(content ? { ...columnsFor(tx, plan, content), sourceType: "manual" as const, ruleId: null, ruleName: null, addedBy: userId } : {}),
      ...(patch.servings !== undefined ? { servings: patch.servings } : {}),
      ...(patch.note !== undefined ? { note: patch.note } : {}),
    };
    if (Object.keys(fields).length > 0) {
      tx.update(mealPlanEntries).set({ ...fields, touched: true }).where(eq(mealPlanEntries.id, id)).run();
    }
    moveEntry(tx, plan, entry, patch.date ?? entry.date, patch.slotId ?? entry.slotId);
  });
  markPlanChanged(ctx, plan);
  return toEntries(ctx, userId, plan, [findEntry(ctx.db, plan, id)])[0];
}

/** The mark stops the daily fill refilling it. Idempotent */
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

/** Never the current one; 409 when none */
export async function rerollEntry(ctx: ServiceCtx, userId: string, id: string, random: () => number = Math.random): Promise<MealPlanEntry> {
  const plan = planFor(ctx, userId);
  const { date, slotId } = findEntry(ctx.db, plan, id);
  const entries = plannedRecipesOf(ctx.db, plan.id);
  const rules = rulesFor(fillRulesOf(ctx, plan), slotId, date);
  const chosen = await choosePlacements(ctx, {
    dates: [date],
    slotIds: [slotId],
    rules,
    taken: new Set(),
    planned: entries.filter((row) => row.entryId !== id),
    candidates: loadCandidates(ctx, plan, { withDiscover: wantsDiscover(rules) }),
    random,
    exclude: entries.find((row) => row.entryId === id)?.original,
  });
  assertSamePlan(ctx, plan, userId);
  ctx.db.transaction((tx) => {
    findEntry(tx, plan, id);
    const [content] = entryValuesOf(tx, plan.id, chosen);
    if (!content) {
      throw new CodedHttpException(409, "conflict", "No other recipe matches the rules for this slot");
    }
    // Somebody may have moved it meanwhile
    const { date: _date, slotId: _slotId, ...fields } = content;
    tx.update(mealPlanEntries).set({ ...fields, servings: null, addedBy: null, touched: false }).where(eq(mealPlanEntries.id, id)).run();
  });
  markPlanChanged(ctx, plan);
  return toEntries(ctx, userId, plan, [findEntry(ctx.db, plan, id)])[0];
}
