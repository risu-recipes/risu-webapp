import type { ServiceCtx } from "../../context";
import type { Tx } from "../../db/connection";
import type { mealPlanEntries } from "../../db/schema";
import type { OutsideRecipe } from "../recipes/outsideRecipe";
import type { Placement, planFill } from "./planFill";
import { inArray } from "drizzle-orm";
import { chunksOf } from "../../db/chunksOf";
import { recipes } from "../../db/schema";
import { PeerError } from "../communities/peerError";
import { getCatalog } from "../foods/catalog";
import { readFoodsOf } from "../foods/peerRecipeFoods";
import { CodedHttpException } from "../http/errors";
import { readOutsideRecipe } from "../recipes/outsideRecipe";
import { isOutsideRef, splitRef } from "../recipes/recipeRef";
import { planFill as fillSlots, takenKey } from "./planFill";
import { keepCopy } from "./plannedCopies";

/** Each round leaves out what could not be read, so this only ends a long row of failures */
const maxRounds = 10;

/** Recipes asked for at once: a fill of two months may need hundreds from one server */
const maxAtOnce = 8;

export interface ChosenRecipe extends Placement {
  /** Null for a recipe stored here */
  outside: OutsideRecipe | null;
}

async function tryToRead(ctx: ServiceCtx, ref: string): Promise<OutsideRecipe | "recipe gone" | "server gone"> {
  const { peerKey, recipeId } = splitRef(ref);
  try {
    return await readOutsideRecipe(ctx, peerKey!, recipeId);
  } catch (error) {
    if (error instanceof PeerError) return "server gone";
    if (error instanceof CodedHttpException && error.code === "not_found") return "recipe gone";
    throw error;
  }
}

/**
 * `planFill`, with the whole recipe for every pick from elsewhere. What cannot be read, or turns out not to suit the
 * rule, is replaced by another pick
 */
export async function choosePlacements(ctx: ServiceCtx, args: Parameters<typeof planFill>[0]): Promise<ChosenRecipe[]> {
  const catalog = getCatalog(ctx);
  const read = new Map<string, OutsideRecipe>();
  const chosen: ChosenRecipe[] = [];
  let candidates = args.candidates;
  for (let round = 0; round < maxRounds; round++) {
    const placements = fillSlots({ ...args, candidates, taken: new Set([...args.taken, ...chosen.map(({ date, slotId }) => takenKey(date, slotId))]), planned: [...args.planned, ...chosen] });
    const goneRecipes = new Set<string>();
    const goneServers = new Set<string | null>();
    const unread = [...new Set(placements.map(({ recipeId }) => recipeId))].filter((ref) => isOutsideRef(ref) && !read.has(ref));
    for (const refs of chunksOf(unread, maxAtOnce)) {
      await Promise.all(refs.filter((ref) => !goneServers.has(splitRef(ref).peerKey)).map(async (ref) => {
        const found = await tryToRead(ctx, ref);
        if (found === "recipe gone") goneRecipes.add(ref);
        else if (found === "server gone") goneServers.add(splitRef(ref).peerKey);
        else read.set(ref, found);
      }));
    }
    for (const placement of placements) {
      const outside = read.get(placement.recipeId) ?? null;
      const leavesOut = args.rules.find(({ id }) => id === placement.ruleId)!.leavesOut;
      // The list of another server only has names, and may be older than the recipe
      if (outside && leavesOut.some((content) => readFoodsOf(catalog, outside.recipe).contents.has(content))) goneRecipes.add(placement.recipeId);
      else if (outside || !isOutsideRef(placement.recipeId)) chosen.push({ ...placement, outside });
    }
    if (goneRecipes.size === 0 && goneServers.size === 0) break;
    candidates = candidates.filter(({ id }) => !goneRecipes.has(id) && !(isOutsideRef(id) && goneServers.has(splitRef(id).peerKey)));
  }
  return chosen;
}

/** The columns of an entry for each pick. Without recipes deleted meanwhile */
export function entryValuesOf(tx: Tx, planId: string, chosen: readonly ChosenRecipe[]) {
  const titles = new Map(tx.select({ id: recipes.id, title: recipes.title }).from(recipes).where(inArray(recipes.id, [...new Set(chosen.map(({ recipeId }) => recipeId))])).all().map((row) => [row.id, row.title]));
  return chosen.flatMap(({ date, slotId, recipeId, outside, ruleId, ruleName }): (typeof mealPlanEntries.$inferInsert)[] => {
    const title = outside ? outside.recipe.title : titles.get(recipeId);
    const content = outside ? { recipeId: null, plannedRecipeId: keepCopy(tx, planId, outside) } : { recipeId, plannedRecipeId: null };
    return title === undefined ? [] : [{ planId, date, slotId, ...content, title, sourceType: "rule", ruleId, ruleName }];
  });
}
