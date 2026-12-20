import type { DbConfigCtx } from "../../context";
import type { RecipeRow } from "../../db/schema";
import type { Viewer } from "./permissions";
import { eq } from "drizzle-orm";
import { recipes } from "../../db/schema";
import { assertCanRead } from "./permissions";

export function findRecipeRow(db: DbConfigCtx["db"], id: string): RecipeRow | undefined {
  return db.select().from(recipes).where(eq(recipes.id, id)).get();
}

/** The recipe row, or 404 when it is missing or the viewer may not read it */
export function readableRow(ctx: DbConfigCtx, viewer: Viewer, id: string): RecipeRow {
  const row = findRecipeRow(ctx.db, id);
  assertCanRead(ctx, viewer, row);
  return row as RecipeRow;
}
