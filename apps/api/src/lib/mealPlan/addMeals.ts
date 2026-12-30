import type { AddMealsInput, AddMealsResult } from "@risu/shared/mealPlan";
import type { ServiceCtx } from "../../context";
import type { Tx } from "../../db/connection";
import type { MealPlanEntryRow, MealPlanRow } from "../../db/schema";
import type { OutsideRecipe } from "../recipes/outsideRecipe";
import { contentsLeftOut } from "@risu/shared/foods/dietaryNeeds";
import { and, eq, inArray } from "drizzle-orm";
import { mealPlanEntries, recipes } from "../../db/schema";
import { getCatalog } from "../foods/catalog";
import { readFoodsOf } from "../foods/peerRecipeFoods";
import { memberIdsOfOwner } from "../households/activeOwner";
import { readerFor } from "../permissions/reader";
import { readOutsideRecipes } from "../recipes/outsideRecipe";
import { isOutsideRef, refOf } from "../recipes/recipeRef";
import { assertSamePlan } from "./entries";
import { toEntries } from "./entryView";
import { markPlanChanged } from "./planEvents";
import { takenKey } from "./planFill";
import { copiesById, keepCopy } from "./plannedCopies";
import { planFor, slotsOf } from "./plans";
import { loadCandidates, needsInPlan, readableIds } from "./pool";
import { keepForUndo } from "./undoMeals";

/**
 * Whole recipes of those from elsewhere. The list of another server only has names, so without those whose recipe turns
 * out not to suit somebody; what the list already said was the person's or a rule's choice
 */
async function suitableOutside(ctx: ServiceCtx, plan: MealPlanRow, refs: readonly string[]): Promise<Map<string, OutsideRecipe>> {
  if (!refs.some(isOutsideRef)) return new Map();
  const leftOut = contentsLeftOut(needsInPlan(ctx.db, plan));
  const listed = new Map(loadCandidates(ctx, plan, { withDiscover: true }).map(({ id, contents }) => [id, contents]));
  const { found } = await readOutsideRecipes(ctx, refs);
  const catalog = getCatalog(ctx);
  return new Map([...found].filter(([ref, { recipe }]) => {
    const { contents } = readFoodsOf(catalog, recipe);
    return !leftOut.some((content) => contents.has(content) && !listed.get(ref)?.has(content));
  }));
}

const inSlot = (plan: MealPlanRow, { date, slotId }: { date: string; slotId: string }) => and(eq(mealPlanEntries.planId, plan.id), eq(mealPlanEntries.date, date), eq(mealPlanEntries.slotId, slotId));

/** Those whose slot is still free, or still holds what the person was shown */
function stillAsShown(ctx: ServiceCtx, plan: MealPlanRow, userId: string, meals: AddMealsInput["meals"]): AddMealsInput["meals"] {
  const held = meals.flatMap(({ date, slotId }) => ctx.db.select().from(mealPlanEntries).where(and(inSlot(plan, { date, slotId }), eq(mealPlanEntries.cleared, false))).all());
  const entries = new Map(toEntries(ctx, userId, plan, held).map((entry) => [takenKey(entry.date, entry.slotId), entry]));
  return meals.filter(({ date, slotId, replaces }) => {
    const entry = entries.get(takenKey(date, slotId));
    return entry?.id === replaces?.entryId && entry?.title === replaces?.title;
  });
}

function insertMeals(tx: Tx, plan: MealPlanRow, userId: string, meals: AddMealsInput["meals"], outside: ReadonlyMap<string, OutsideRecipe>, readable: ReadonlySet<string>) {
  const slotIds = new Set(slotsOf(tx, plan.id).map((slot) => slot.id));
  const titles = new Map(tx.select({ id: recipes.id, title: recipes.title }).from(recipes).where(inArray(recipes.id, [...readable])).all().map((row) => [row.id, row.title]));
  return meals.flatMap(({ date, slotId, recipeId, serverKey }): { addedId: string; before: MealPlanEntryRow | null }[] => {
    const from = serverKey ? outside.get(refOf(recipeId, serverKey)) : undefined;
    const title = serverKey ? from?.recipe.title : titles.get(recipeId);
    const before = tx.select().from(mealPlanEntries).where(inSlot(plan, { date, slotId })).get() ?? null;
    if (title === undefined || !slotIds.has(slotId)) return [];
    if (before) tx.delete(mealPlanEntries).where(eq(mealPlanEntries.id, before.id)).run();
    const content = from ? { recipeId: null, plannedRecipeId: keepCopy(tx, plan.id, from) } : { recipeId, plannedRecipeId: null };
    const { id } = tx.insert(mealPlanEntries).values({ planId: plan.id, date, slotId, ...content, title, sourceType: "manual", addedBy: userId }).returning({ id: mealPlanEntries.id }).get();
    return [{ addedId: id, before }];
  });
}

/** What can no longer be planned as asked is skipped: the slot changed, or somebody in the plan may not read the recipe */
export async function addMeals(ctx: ServiceCtx, userId: string, { meals }: AddMealsInput): Promise<AddMealsResult> {
  const plan = planFor(ctx, userId);
  const outside = await suitableOutside(ctx, plan, meals.map(({ recipeId, serverKey }) => refOf(recipeId, serverKey)));
  assertSamePlan(ctx, plan, userId);
  const stored = meals.flatMap(({ recipeId, serverKey }) => (serverKey ? [] : [recipeId]));
  const readable = new Set(readableIds(ctx, stored, memberIdsOfOwner(ctx.db, plan).map((id) => readerFor(ctx, { id }))));
  const unchanged = stillAsShown(ctx, plan, userId, meals);
  const { added, copies } = ctx.db.transaction((tx) => {
    // Before `keepCopy` changes them
    const held = tx.select({ id: mealPlanEntries.plannedRecipeId }).from(mealPlanEntries).where(eq(mealPlanEntries.planId, plan.id)).all();
    const copiesBefore = copiesById(tx, held.map(({ id }) => id));
    const inserted = insertMeals(tx, plan, userId, unchanged, outside, readable);
    return { added: inserted, copies: inserted.flatMap(({ before }) => copiesBefore.get(before?.plannedRecipeId ?? "") ?? []) };
  });
  if (added.length > 0) markPlanChanged(ctx, plan);
  return {
    added: added.length,
    skipped: meals.length - added.length,
    undoId: added.length > 0 ? keepForUndo(ctx.db, { planId: plan.id, userId, added, copies }) : null,
  };
}
