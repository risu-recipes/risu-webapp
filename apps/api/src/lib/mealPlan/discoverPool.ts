import type { SQL } from "drizzle-orm";
import type { ServiceCtx } from "../../context";
import type { Candidate } from "./planFill";
import { sql } from "drizzle-orm";
import { peerRecipes } from "../../db/schema";
import { localCategories } from "../communities/peerRecipeView";
import { peerRecipeFoods } from "../foods/peerRecipeFoods";
import { refOf } from "../recipes/recipeRef";

/** Recipes of other servers and sources. `where` comes from `discoverWhere`; `known` are the originals of recipes the plan can use anyway */
export function outsideCandidates(ctx: ServiceCtx, where: SQL | undefined, known: ReadonlySet<string>, lastCooked: ReadonlyMap<string, string>): Candidate[] {
  const local = localCategories(ctx.db);
  const rows = ctx.db
    .select({
      id: peerRecipes.id,
      version: peerRecipes.version,
      peerKey: peerRecipes.peerKey,
      recipeId: peerRecipes.recipeId,
      totalTime: peerRecipes.totalTime,
      difficulty: sql<number>`${peerRecipes.entry} ->> '$.difficulty'`,
      categoryNames: peerRecipes.categoryNames,
    })
    .from(peerRecipes)
    .where(where)
    .all();
  const read = peerRecipeFoods(ctx, rows);
  return rows.flatMap((row): Candidate[] => {
    const ref = refOf(row.recipeId, row.peerKey);
    // Gone since the rows were read
    const foods = read.get(row.id);
    if (known.has(ref) || !foods) return [];
    return [{
      id: ref,
      isUnsaved: true,
      totalMinutes: row.totalTime / 60,
      difficulty: row.difficulty,
      categoryIds: new Set(local.match(row.categoryNames).categoryIds),
      labelsByUser: new Map(),
      lastCookedOn: lastCooked.get(ref) ?? null,
      contents: foods.contents,
      foods: foods.foods,
    }];
  });
}
