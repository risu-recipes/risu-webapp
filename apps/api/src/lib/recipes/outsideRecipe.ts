import type { CommunityServer } from "@risu/shared/community";
import type { PeerRecipe } from "@risu/shared/peer";
import type { ServiceCtx } from "../../context";
import type { SourcePictures } from "../../db/schema";
import { isSourceKey } from "@risu/shared/source";
import { chunksOf } from "../../db/chunksOf";
import { readCommunityRecipe } from "../communities/communityRecipes";
import { PeerError } from "../communities/peerError";
import { CodedHttpException } from "../http/errors";
import { storedRecipe } from "../sources/sourceRecipes";
import { isOutsideRef, splitRef } from "./recipeRef";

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

/** Recipes asked for at once: a fill of two months may need hundreds from one server */
const maxAtOnce = 8;

async function tryToRead(ctx: ServiceCtx, ref: string): Promise<OutsideRecipe | "recipe gone" | "server gone"> {
  const { peerKey, recipeId } = splitRef(ref);
  try {
    return await readOutsideRecipe(ctx, peerKey!, recipeId);
  } catch (error) {
    if (error instanceof PeerError) return "server gone";
    if (error instanceof CodedHttpException && error.code === "not_found") return "recipe gone";
    throw error;
  }
}

export interface OutsideRecipes {
  /** By `refOf` */
  found: Map<string, OutsideRecipe>;
  goneRecipes: Set<string>;
  /** Their keys. A server is not asked again once it did not answer */
  goneServers: Set<string | null>;
}

/** Those of `refs` that are from elsewhere */
export async function readOutsideRecipes(ctx: ServiceCtx, refs: readonly string[]): Promise<OutsideRecipes> {
  const [found, goneRecipes, goneServers]: [OutsideRecipes["found"], Set<string>, Set<string | null>] = [new Map(), new Set(), new Set()];
  for (const chunk of chunksOf([...new Set(refs)].filter(isOutsideRef), maxAtOnce)) {
    await Promise.all(chunk.filter((ref) => !goneServers.has(splitRef(ref).peerKey)).map(async (ref) => {
      const read = await tryToRead(ctx, ref);
      if (read === "recipe gone") goneRecipes.add(ref);
      else if (read === "server gone") goneServers.add(splitRef(ref).peerKey);
      else found.set(ref, read);
    }));
  }
  return { found, goneRecipes, goneServers };
}
