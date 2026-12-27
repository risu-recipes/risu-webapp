import type { Context } from "hono";
import type { AppContext } from "../context";
import { discoverQuerySchema } from "@risu/shared/recipe";
import { viewerOf } from "../lib/auth/permissions";
import { listDiscover } from "../lib/communities/discoverList";

/** listRecipes checks visitor access; members also see Household recipes, own ones are left out */
export function getDiscover(ctx: AppContext) {
  return (c: Context) => c.json(listDiscover(ctx, viewerOf(c), discoverQuerySchema.parse(c.req.query())));
}
