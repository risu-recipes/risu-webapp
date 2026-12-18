import type { AppContext } from "../../context";
import type { RecipeRow } from "../../db/schema";
import type { Viewer } from "./permissions";
import { eq } from "drizzle-orm";
import { recipes } from "../../db/schema";
import { assertCanRead } from "./permissions";

type Ctx = Pick<AppContext, "db" | "config">;

export function findRecipeRow(db: Ctx["db"], id: string): RecipeRow | undefined {
  return db.select().from(recipes).where(eq(recipes.id, id)).get();
}

/** The recipe row, or 404 when it is missing or the viewer may not read it */
export function readableRow(ctx: Ctx, viewer: Viewer, id: string): RecipeRow {
  const row = findRecipeRow(ctx.db, id);
  assertCanRead(ctx, viewer, row);
  return row as RecipeRow;
}
