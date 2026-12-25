import type { Context } from "hono";
import type { AppContext } from "../context";
import { discoverQuerySchema } from "@risu/shared/recipe";
import { viewerOf } from "../lib/auth/permissions";
import { listDiscover } from "../lib/communities/discoverList";

/** Open to visitors while the admin allows public content (checked by listRecipes); signed-in members of a household also find its Household recipes. The viewer's own recipes are left out: they are in the library */
export function getDiscover(ctx: AppContext) {
  return (c: Context) => c.json(listDiscover(ctx, viewerOf(c), discoverQuerySchema.parse(c.req.query())));
}
