import type { DbConfigCtx } from "../../context";
import type { Db, Reader } from "../../db/connection";
import type { RecipeRow } from "../../db/schema";
import type { Viewer } from "../auth/permissions";
import { eq, inArray } from "drizzle-orm";
import { distinct } from "../../db/distinct";
import { recipes } from "../../db/schema";
import { assertCanEdit, assertCanRead } from "./permissions";

export function findRecipeRow(db: Db, id: string): RecipeRow | undefined {
  return db.select().from(recipes).where(eq(recipes.id, id)).get();
}

/** The recipes behind the ids, by id, readable or not; deleted ones are missing */
export function recipeRowsById(db: Reader, ids: (string | null)[]): Map<string, RecipeRow> {
  const rows = db.select().from(recipes).where(inArray(recipes.id, distinct(ids))).all();
  return new Map(rows.map((row) => [row.id, row]));
}

/** What it takes to name a recipe and to tell who may read it, without its content */
export type RecipeHead = Pick<RecipeRow, "id" | "title" | "ownerId" | "visibility">;

/** Like `recipeRowsById`, for callers that do not need the content */
export function recipeHeadsById(db: Reader, ids: (string | null)[]): Map<string, RecipeHead> {
  const rows = db.select({ id: recipes.id, title: recipes.title, ownerId: recipes.ownerId, visibility: recipes.visibility }).from(recipes).where(inArray(recipes.id, distinct(ids))).all();
  return new Map(rows.map((row) => [row.id, row]));
}

/** The recipe row, or 404 when it is missing or the viewer may not read it */
export function readableRow(ctx: DbConfigCtx, viewer: Viewer, id: string): RecipeRow {
  const row = findRecipeRow(ctx.db, id);
  assertCanRead(ctx, viewer, row);
  return row as RecipeRow;
}

/** The recipe row when the viewer owns it: 404 if they cannot read it, 403 if they can but it is not theirs */
export function editableRow(ctx: DbConfigCtx, viewer: { id: string }, id: string): RecipeRow {
  const row = readableRow(ctx, viewer, id);
  assertCanEdit(viewer, row);
  return row;
}
