import type { RecipeMeta } from "@risu/shared/recipe";
import type { Db } from "../../db/connection";
import type { Viewer } from "./permissions";
import { and, asc, eq, inArray } from "drizzle-orm";
import { ZodRealError } from "zod";
import { categories, labels, recipeCategories, userRecipeLabels } from "../../db/schema";

/** A database or a transaction of it */
type Writer = Pick<Db, "select" | "insert" | "delete">;

export type RecipeLinks = { categoryIds: string[] } & Pick<RecipeMeta, "labelIds">;

/** Category ids of the recipes and the viewer's own label ids, in two queries for all of them */
export function linksFor(db: Db, viewer: Viewer, recipeIds: string[]): Map<string, RecipeLinks> {
  const links = new Map<string, RecipeLinks>(recipeIds.map((id) => [id, { categoryIds: [], labelIds: [] }]));
  if (recipeIds.length === 0) {
    return links;
  }
  const categoryRows = db
    .select()
    .from(recipeCategories)
    .where(inArray(recipeCategories.recipeId, recipeIds))
    .orderBy(asc(recipeCategories.categoryId))
    .all();
  for (const row of categoryRows) {
    links.get(row.recipeId)?.categoryIds.push(row.categoryId);
  }
  if (viewer) {
    // Only the viewer's rows: what others put on a recipe is theirs alone
    const labelRows = db
      .select()
      .from(userRecipeLabels)
      .where(and(eq(userRecipeLabels.userId, viewer.id), inArray(userRecipeLabels.recipeId, recipeIds)))
      .orderBy(asc(userRecipeLabels.labelId))
      .all();
    for (const row of labelRows) {
      links.get(row.recipeId)?.labelIds.push(row.labelId);
    }
  }
  return links;
}

function assertKnown(db: Db, ids: string[], table: typeof categories | typeof labels, field: string, what: string): void {
  if (ids.length === 0) {
    return;
  }
  const known = new Set(db.select({ id: table.id }).from(table).where(inArray(table.id, ids)).all().map((row) => row.id));
  const unknown = ids.findIndex((id) => !known.has(id));
  if (unknown >= 0) {
    // The error zod itself throws (it must be a real Error for Hono), so clients see the same shape as for any failed check
    throw new ZodRealError([{ code: "custom", path: [field, unknown], message: `Unknown ${what}`, input: ids[unknown] }]);
  }
}

export const assertCategoriesExist = (db: Db, ids: string[]) => assertKnown(db, ids, categories, "categoryIds", "category");
export const assertLabelsExist = (db: Db, ids: string[]) => assertKnown(db, ids, labels, "labelIds", "label");

/** Replaces the categories of a recipe */
export function setRecipeCategories(db: Writer, recipeId: string, categoryIds: string[]): void {
  db.delete(recipeCategories).where(eq(recipeCategories.recipeId, recipeId)).run();
  if (categoryIds.length > 0) {
    db.insert(recipeCategories).values(categoryIds.map((categoryId) => ({ recipeId, categoryId }))).run();
  }
}

/** Replaces the viewer's labels on a recipe; other users' labels stay */
export function setUserRecipeLabels(db: Writer, userId: string, recipeId: string, labelIds: string[]): void {
  db.delete(userRecipeLabels).where(and(eq(userRecipeLabels.userId, userId), eq(userRecipeLabels.recipeId, recipeId))).run();
  if (labelIds.length > 0) {
    db.insert(userRecipeLabels).values(labelIds.map((labelId) => ({ userId, recipeId, labelId }))).run();
  }
}
