import type { DbConfigCtx } from "../../context";
import type { Db, Reader } from "../../db/connection";
import type { RecipeRow } from "../../db/schema";
import type { Viewer } from "../auth/permissions";
import { eq, inArray } from "drizzle-orm";
import { distinct } from "../../db/distinct";
import { recipes } from "../../db/schema";
import { CodedHttpException } from "../http/errors";
import { readerFor } from "../permissions/reader";
import { assertCanEdit, assertCanRead } from "./permissions";

export function findRecipeRow(db: Db, id: string): RecipeRow | undefined {
  return db.select().from(recipes).where(eq(recipes.id, id)).get();
}

/** Readable or not; deleted ones are missing */
export function recipeRowsById(db: Reader, ids: (string | null)[]): Map<string, RecipeRow> {
  const rows = db.select().from(recipes).where(inArray(recipes.id, distinct(ids))).all();
  return new Map(rows.map((row) => [row.id, row]));
}

export type RecipeHead = Pick<RecipeRow, "id" | "title" | "ownerId" | "visibility">;

export function recipeHeadsById(db: Reader, ids: (string | null)[]): Map<string, RecipeHead> {
  const rows = db.select({ id: recipes.id, title: recipes.title, ownerId: recipes.ownerId, visibility: recipes.visibility }).from(recipes).where(inArray(recipes.id, distinct(ids))).all();
  return new Map(rows.map((row) => [row.id, row]));
}

export function readableRow(ctx: DbConfigCtx, viewer: Viewer, id: string): RecipeRow {
  const row = findRecipeRow(ctx.db, id);
  assertCanRead(ctx, viewer, row);
  return row as RecipeRow;
}

/** 404 if unreadable, 403 if not owned */
export function editableRow(ctx: DbConfigCtx, viewer: { id: string }, id: string): RecipeRow {
  const row = readableRow(ctx, viewer, id);
  assertCanEdit(viewer, row);
  return row;
}

/** All or nothing: 404 `recipes_gone` without saying whether missing or unreadable */
export function readableHeads(ctx: DbConfigCtx, viewer: { id: string }, ids: string[]): RecipeHead[] {
  return allReadable(ctx, viewer, ids, recipeHeadsById(ctx.db, ids));
}

export function readableRows(ctx: DbConfigCtx, viewer: { id: string }, ids: string[]): RecipeRow[] {
  return allReadable(ctx, viewer, ids, recipeRowsById(ctx.db, ids));
}

function allReadable<Row extends RecipeHead>(ctx: DbConfigCtx, viewer: { id: string }, ids: string[], found: Map<string, Row>): Row[] {
  const canRead = readerFor(ctx, viewer);
  return ids.map((id) => {
    const row = found.get(id);
    if (!row || !canRead(row)) {
      throw new CodedHttpException(404, "recipes_gone", "One of the recipes was not found; nothing was changed");
    }
    return row;
  });
}

/** 403 unless all are owned */
export function editableHeads(ctx: DbConfigCtx, viewer: { id: string }, ids: string[]): RecipeHead[] {
  const heads = readableHeads(ctx, viewer, ids);
  heads.forEach((head) => assertCanEdit(viewer, head));
  return heads;
}
