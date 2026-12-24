import type { CookScope } from "@risu/shared/cook";
import type { SQL } from "drizzle-orm";
import type { ServiceCtx } from "../../context";
import type { Viewer } from "../recipes/permissions";
import { and, or } from "drizzle-orm";
import { recipes } from "../../db/schema";
import { readerFor } from "../recipes/permissions";
import { libraryWhere, publicWhere } from "../recipes/readerScopes";

/** The library, or with `everyone` every public recipe as well (owners that are banned left out, as on Discover); visitors have no library */
function scopeWhere(ctx: ServiceCtx, viewer: Viewer, scope: CookScope): SQL | undefined {
  if (!viewer) return publicWhere(ctx.db);
  const library = libraryWhere(ctx, viewer.id);
  return scope === "mine" ? library : or(library, publicWhere(ctx.db));
}

/** The recipes of the scope the viewer can read, with what matching needs; `narrow` limits them further */
export function recipesInScope(ctx: ServiceCtx, viewer: Viewer, scope: CookScope, narrow?: SQL) {
  const canRead = readerFor(ctx, viewer);
  return ctx.db
    .select({ id: recipes.id, title: recipes.title, ownerId: recipes.ownerId, visibility: recipes.visibility, prepTime: recipes.prepTime, cookingTime: recipes.cookingTime })
    .from(recipes)
    .where(and(scopeWhere(ctx, viewer, scope), narrow))
    .all()
    .filter((row) => canRead(row));
}
