import type { CommunityRecipe } from "@risu/shared/community";
import type { Recipe } from "@risu/shared/recipe";
import type { ServiceCtx } from "../../context";
import type { SourcePictures } from "../../db/schema";
import type { LoadPicture } from "../recipes/copyPeerRecipe";
import type { OutsideRecipe } from "../recipes/outsideRecipe";
import { and, eq } from "drizzle-orm";
import { peerRecipes, sourceRecipes } from "../../db/schema";
import { toCommunityRecipe } from "../communities/peerRecipeView";
import { CodedHttpException } from "../http/errors";
import { limitAction } from "../http/rateLimit";
import { rateLimits } from "../http/rateLimits";
import { copyPeerRecipe } from "../recipes/copyPeerRecipe";
import { shownSources } from "./sources";

/** For all pictures of a copy */
const maxPicturesMs = 60 * 1000;

const notFound = () => new CodedHttpException(404, "not_found", "Recipe not found");

/** Only of shown sources */
export function findStoredRecipe(ctx: ServiceCtx, key: string, recipeId: string): OutsideRecipe | undefined {
  const server = shownSources(ctx).find((shown) => shown.key === key);
  const stored = server && ctx.db.select({ recipe: sourceRecipes.recipe, pictures: sourceRecipes.pictures, originalUrl: sourceRecipes.originalUrl })
    .from(sourceRecipes)
    .innerJoin(peerRecipes, eq(peerRecipes.id, sourceRecipes.id))
    .where(and(eq(peerRecipes.peerKey, key), eq(peerRecipes.recipeId, recipeId)))
    .get();
  return stored && { server, ...stored };
}

export function storedRecipe(ctx: ServiceCtx, key: string, recipeId: string): OutsideRecipe {
  const stored = findStoredRecipe(ctx, key, recipeId);
  if (!stored) throw notFound();
  return stored;
}

export function openSourceRecipe(ctx: ServiceCtx, viewer: { id: string }, key: string, recipeId: string): CommunityRecipe {
  const { server, recipe, originalUrl } = storedRecipe(ctx, key, recipeId);
  return toCommunityRecipe(ctx, viewer, server, recipe, { originalUrl });
}

/** `cover`, `cover-thumb` or `steps/<id>` */
function addressOf(pictures: SourcePictures | null, picture: string): string | null {
  if (!pictures) return null;
  if (picture === "cover") return pictures.cover;
  if (picture === "cover-thumb") return pictures.coverThumb;
  const stepId = picture.replace("steps/", "");
  return Object.hasOwn(pictures.steps, stepId) ? pictures.steps[stepId]! : null;
}

/** Only addresses the source gave, so nobody can make this server send arbitrary requests */
export async function passSourcePicture(ctx: ServiceCtx, pictures: SourcePictures | null, picture: string) {
  const address = addressOf(pictures, picture);
  const found = address && (await ctx.sources.picture(address));
  if (!found) throw notFound();
  return found;
}

export const sourcePicture = async (ctx: ServiceCtx, key: string, recipeId: string, picture: string) => passSourcePicture(ctx, storedRecipe(ctx, key, recipeId).pictures, picture);

/** A copy without its pictures is better than none, so trouble with them is no error */
export function pictureLoader(load: (picture: string) => Promise<{ body: ReadableStream<Uint8Array> }>): LoadPicture {
  const until = Date.now() + maxPicturesMs;
  return async (picture) => {
    if (Date.now() > until) return null;
    try {
      const { body } = await load(picture);
      return new Uint8Array(await new Response(body).arrayBuffer());
    } catch {
      return null;
    }
  };
}

export async function copySourceRecipe(ctx: ServiceCtx, viewer: { id: string }, key: string, recipeId: string): Promise<Recipe> {
  const { recipe, pictures } = storedRecipe(ctx, key, recipeId);
  limitAction(ctx, `community-copy:${viewer.id}`, rateLimits.communityCopy);
  return copyPeerRecipe(ctx, viewer, key, recipe, pictureLoader((picture) => passSourcePicture(ctx, pictures, picture)));
}
