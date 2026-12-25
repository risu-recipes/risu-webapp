import type { Recipe, RecipeSummary } from "@risu/shared/recipe";
import type { ServiceCtx } from "../../context";
import type { RecipeRow } from "../../db/schema";
import type { Viewer } from "../auth/permissions";
import type { Catalog } from "../foods/catalog";
import type { OwnerRow } from "../users/owners";
import type { RecipeImageInfo } from "./recipeImages";
import type { RecipeLinks } from "./recipeLinks";
import { asc, eq, getTableColumns, inArray } from "drizzle-orm";
import { recipes, user as userTable } from "../../db/schema";
import { getCatalog } from "../foods/catalog";
import { recipeFoodFields } from "../foods/recipeNutrition";
import { readerFor } from "../permissions/reader";
import { ownerColumns, ownersById, toOwner } from "../users/owners";
import { lastCookedFor } from "./cooked";
import { ownCopiesOf } from "./ownCopies";
import { communityFor } from "./ratings";
import { imageInfoFor } from "./recipeImages";
import { linksFor } from "./recipeLinks";
import { originsFor } from "./recipeOrigins";
import { readableRow } from "./recipeRows";
import { savedIdsOf } from "./saved";

const { ingredientCategories: _ingredients, stepCategories: _steps, note: _note, sources: _sources, ...columns } = getTableColumns(recipes);

/** The columns a summary is made of. Lists read only these: the content of a recipe is large, and parsing it takes time */
export const summaryColumns = columns;
export type SummaryRow = Omit<RecipeRow, "ingredientCategories" | "stepCategories" | "note" | "sources">;

type Extras = RecipeImageInfo & RecipeLinks & Pick<RecipeSummary, "lastCookedAt" | "saved" | "basedOn" | "community">;

/** Images, categories, the viewer's labels, saved flag and origin of the recipes, batched */
function extrasFor(ctx: ServiceCtx, viewer: Viewer, rows: SummaryRow[]): Map<string, Extras> {
  const { db } = ctx;
  const recipeIds = rows.map((row) => row.id);
  const images = imageInfoFor(db, recipeIds);
  const links = linksFor(db, viewer, recipeIds);
  const cooked = lastCookedFor(db, viewer, recipeIds);
  const saved = savedIdsOf(db, viewer?.id, recipeIds);
  const origins = originsFor(ctx, viewer, rows);
  const community = communityFor(db, viewer, rows);
  return new Map(recipeIds.map((id) => [id, { ...images.get(id)!, ...links.get(id)!, lastCookedAt: cooked.get(id) ?? null, saved: saved.has(id), basedOn: origins.get(id) ?? null, community: community.get(id)! }]));
}

function toSummary(row: SummaryRow, owner: OwnerRow, viewer: Viewer, extras: Extras): RecipeSummary {
  return {
    id: row.id,
    owner: toOwner(owner),
    title: row.title,
    description: row.description,
    language: row.language,
    visibility: row.visibility,
    difficulty: row.difficulty,
    // The owner's rating is theirs alone
    rating: viewer?.id === row.ownerId ? row.rating : null,
    prepTime: row.prepTime,
    cookingTime: row.cookingTime,
    totalTime: row.prepTime + row.cookingTime,
    amountsTo: row.amountsTo,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    ...extras,
  };
}

/** The rows as the viewer sees them, in their order */
export function toSummaries(ctx: ServiceCtx, viewer: Viewer, rows: { recipe: SummaryRow; owner: OwnerRow }[]): RecipeSummary[] {
  const extras = extrasFor(ctx, viewer, rows.map((row) => row.recipe));
  return rows.map(({ recipe, owner }) => toSummary(recipe, owner, viewer, extras.get(recipe.id)!));
}

/** Whole recipes as the viewer sees them. `catalog` gives the ingredients' foods and the nutrition */
function toRecipes(ctx: ServiceCtx, viewer: Viewer, rows: RecipeRow[], catalog: Catalog): Recipe[] {
  const owners = ownersById(ctx.db, rows.map((row) => row.ownerId));
  const summaries = toSummaries(ctx, viewer, rows.map((recipe) => ({ recipe, owner: owners.get(recipe.ownerId)! })));
  const myCopyOf = ownCopiesOf(ctx.db, viewer, rows.map((row) => ({ peerKey: null, recipeId: row.id })));
  return rows.map((row, index) => ({
    ...summaries[index],
    // A recipe of the household can become one's own after one copied it
    myCopyId: row.ownerId === viewer?.id ? null : myCopyOf({ peerKey: null, recipeId: row.id }),
    ingredientCategories: row.ingredientCategories,
    stepCategories: row.stepCategories,
    note: row.note,
    sources: row.sources,
    ...recipeFoodFields(catalog, row),
  }));
}

/** One whole recipe; the caller has checked that the viewer may read it */
export function toRecipe(ctx: ServiceCtx, viewer: Viewer, row: RecipeRow, catalog = getCatalog(ctx)): Recipe {
  return toRecipes(ctx, viewer, [row], catalog)[0];
}

export function getRecipe(ctx: ServiceCtx, viewer: Viewer, id: string): Recipe {
  return toRecipe(ctx, viewer, readableRow(ctx, viewer, id));
}

const fullRecipeBatch = 500;

/** `toRecipe` for many: the extras are read per batch, not per recipe */
export function toManyRecipes(ctx: ServiceCtx, viewer: Viewer, rows: RecipeRow[]): Recipe[] {
  const catalog = getCatalog(ctx);
  const result: Recipe[] = [];
  for (let start = 0; start < rows.length; start += fullRecipeBatch) {
    result.push(...toRecipes(ctx, viewer, rows.slice(start, start + fullRecipeBatch), catalog));
  }
  return result;
}

/** Every recipe the user owns in full, oldest first, as `getRecipe` gives them */
export function getOwnRecipes(ctx: ServiceCtx, viewer: { id: string }): Recipe[] {
  return toManyRecipes(ctx, viewer, ctx.db.select().from(recipes).where(eq(recipes.ownerId, viewer.id)).orderBy(asc(recipes.createdAt), asc(recipes.id)).all());
}

/** Summaries of the given recipes the viewer can read, by id (unreadable and unknown ids are left out) */
export function summariesFor(ctx: ServiceCtx, viewer: Viewer, ids: string[]): Map<string, RecipeSummary> {
  const canRead = readerFor(ctx, viewer);
  const rows = ctx.db
    .select({ recipe: summaryColumns, owner: ownerColumns })
    .from(recipes)
    .innerJoin(userTable, eq(userTable.id, recipes.ownerId))
    .where(inArray(recipes.id, ids))
    .all()
    .filter((row) => canRead(row.recipe));
  return new Map(toSummaries(ctx, viewer, rows).map((recipe) => [recipe.id, recipe]));
}
