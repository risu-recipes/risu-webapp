import type { CommunityRecipe } from "@risu/shared/community";
import type { Recipe } from "@risu/shared/recipe";
import type { ServiceCtx } from "../../context";
import type { SourcePictures } from "../../db/schema";
import { and, eq } from "drizzle-orm";
import { peerRecipes, sourceRecipes } from "../../db/schema";
import { toCommunityRecipe } from "../communities/peerRecipeView";
import { CodedHttpException } from "../http/errors";
import { limitAction } from "../http/rateLimit";
import { rateLimits } from "../http/rateLimits";
import { copyPeerRecipe } from "../recipes/copyPeerRecipe";
import { SourceError } from "./sourceError";
import { shownSources } from "./sources";

/** For all pictures of a copy */
const maxPicturesMs = 60 * 1000;

const notFound = () => new CodedHttpException(404, "not_found", "Recipe not found");

/** Only of shown sources */
function storedRecipe(ctx: ServiceCtx, key: string, recipeId: string) {
  const source = shownSources(ctx).find((shown) => shown.key === key);
  const stored = source && ctx.db.select({ recipe: sourceRecipes.recipe, pictures: sourceRecipes.pictures, originalUrl: sourceRecipes.originalUrl })
    .from(sourceRecipes)
    .innerJoin(peerRecipes, eq(peerRecipes.id, sourceRecipes.id))
    .where(and(eq(peerRecipes.peerKey, key), eq(peerRecipes.recipeId, recipeId)))
    .get();
  if (!stored) throw notFound();
  return { source, ...stored };
}

export function openSourceRecipe(ctx: ServiceCtx, viewer: { id: string }, key: string, recipeId: string): CommunityRecipe {
  const { source, recipe, originalUrl } = storedRecipe(ctx, key, recipeId);
  return toCommunityRecipe(ctx, viewer, source, recipe, originalUrl);
}

/** `cover`, `cover-thumb` or `steps/<id>` */
function addressOf(pictures: SourcePictures, picture: string): string | null {
  if (picture === "cover") return pictures.cover;
  if (picture === "cover-thumb") return pictures.coverThumb;
  const stepId = picture.replace("steps/", "");
  return Object.hasOwn(pictures.steps, stepId) ? pictures.steps[stepId]! : null;
}

/** Only addresses the source gave, so nobody can make this server send arbitrary requests */
export async function sourcePicture(ctx: ServiceCtx, key: string, recipeId: string, picture: string) {
  const address = addressOf(storedRecipe(ctx, key, recipeId).pictures, picture);
  const found = address && (await ctx.sources.picture(address));
  if (!found) throw notFound();
  return found;
}

/** The recipe is stored here, so a copy without its pictures is better than none */
export async function copySourceRecipe(ctx: ServiceCtx, viewer: { id: string }, key: string, recipeId: string): Promise<Recipe> {
  const { recipe, pictures } = storedRecipe(ctx, key, recipeId);
  limitAction(ctx, `community-copy:${viewer.id}`, rateLimits.communityCopy);
  const until = Date.now() + maxPicturesMs;
  return copyPeerRecipe(ctx, viewer, key, recipe, async (picture) => {
    const address = addressOf(pictures, picture);
    if (!address || Date.now() > until) return null;
    try {
      const found = await ctx.sources.picture(address);
      return found && new Uint8Array(await new Response(found.body).arrayBuffer());
    } catch (error) {
      if (error instanceof SourceError) return null;
      throw error;
    }
  });
}
