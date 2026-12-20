import type { DbConfigCtx } from "../../../context";
import { listCategories } from "../../categories/categories";
import { createPinnedGet } from "../../http/outbound/pinnedFetch";
import { resolveHost } from "../../http/outbound/targets";
import { appVersion } from "../../version";
import { RecipeImporter } from "./RecipeImporter";

/** The importer as the server runs it: the guarded transport, the system's DNS and the instance's categories */
export function createRecipeImporter(ctx: DbConfigCtx): RecipeImporter {
  const policy = { allowPrivate: ctx.config.recipes.import_allow_private_targets, allowPublicHttp: true };
  return new RecipeImporter({
    fetchOnce: createPinnedGet(policy, resolveHost),
    lookup: resolveHost,
    categories: () => listCategories(ctx.db),
    policy,
    userAgent: `Risu/${appVersion} (recipe import)`,
  });
}
