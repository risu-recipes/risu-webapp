import type { Context } from "hono";
import type { AppContext } from "../context";
import { discoverQuerySchema, discoverSortOf } from "@risu/shared/recipe";
import { viewerOf } from "../lib/auth/permissions";
import { listRecipes } from "../lib/recipes/recipeList";

/** Open to visitors while the admin allows public content (checked by listRecipes); signed-in members of a household also find its Household recipes. The viewer's own recipes are left out: they are in the library */
export function getDiscover(ctx: AppContext) {
  return (c: Context) => {
    const query = discoverQuerySchema.parse(c.req.query());
    return c.json(listRecipes(ctx, viewerOf(c), { ...query, sort: discoverSortOf(query), scope: "public" }, { withHousehold: true, othersOnly: true }));
  };
}
