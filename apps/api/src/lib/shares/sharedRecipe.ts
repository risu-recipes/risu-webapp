import type { SharedRecipe } from "@risu/shared/share";
import type { AppContext } from "../../context";
import type { RecipeRow } from "../../db/schema";
import { eq } from "drizzle-orm";
import { user as userTable } from "../../db/schema";
import { imageInfoFor } from "../recipes/recipeImages";

type Ctx = Pick<AppContext, "db">;

/** Image URLs of a shared recipe: under the token, so they need no account (the `v` busts caches like elsewhere) */
export function sharedImageUrls(token: string, info: { hasCover: boolean; stepPictureIds: string[]; imageVersion: number }) {
  const base = `/api/v1/shared/${encodeURIComponent(token)}/images`;
  const version = `?v=${info.imageVersion}`;
  return {
    coverUrl: info.hasCover ? `${base}/cover${version}` : null,
    coverThumbUrl: info.hasCover ? `${base}/cover-thumb${version}` : null,
    stepPictureUrls: Object.fromEntries(info.stepPictureIds.map((stepId) => [stepId, `${base}/steps/${encodeURIComponent(stepId)}${version}`])),
  };
}

/** The recipe as a link holder sees it: content and the owner's name, nothing personal and no ids */
export function toSharedRecipe(ctx: Ctx, token: string, row: RecipeRow): SharedRecipe {
  const owner = ctx.db.select({ name: userTable.name, displayName: userTable.displayName }).from(userTable).where(eq(userTable.id, row.ownerId)).get()!;
  const info = imageInfoFor(ctx.db, [row.id]).get(row.id)!;
  return {
    title: row.title,
    description: row.description,
    language: row.language,
    difficulty: row.difficulty,
    prepTime: row.prepTime,
    cookingTime: row.cookingTime,
    totalTime: row.prepTime + row.cookingTime,
    amountsTo: row.amountsTo,
    ingredientCategories: row.ingredientCategories,
    stepCategories: row.stepCategories,
    note: row.note,
    sources: row.sources,
    owner: { displayName: owner.displayName || owner.name },
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    ...sharedImageUrls(token, info),
  };
}
