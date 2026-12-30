import type { CommunityServer } from "@risu/shared/community";
import type { PeerRecipe } from "@risu/shared/peer";
import type { ServiceCtx } from "../../context";
import type { SourcePictures } from "../../db/schema";
import { isSourceKey } from "@risu/shared/source";
import { readCommunityRecipe } from "../communities/communityRecipes";
import { storedRecipe } from "../sources/sourceRecipes";

/** A whole recipe of another server or a source */
export interface OutsideRecipe {
  server: CommunityServer;
  recipe: PeerRecipe;
  /** Null for other servers, which are asked by recipe id */
  pictures: SourcePictures | null;
  originalUrl: string | null;
}

/** Only recipes Discover lists. Another server is asked, so this can take a while and throw a PeerError */
export async function readOutsideRecipe(ctx: ServiceCtx, peerKey: string, recipeId: string): Promise<OutsideRecipe> {
  return isSourceKey(peerKey) ? storedRecipe(ctx, peerKey, recipeId) : { ...(await readCommunityRecipe(ctx, peerKey, recipeId)), pictures: null, originalUrl: null };
}
