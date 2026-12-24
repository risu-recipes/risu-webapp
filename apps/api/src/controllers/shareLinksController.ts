import type { Context } from "hono";
import type { AppContext } from "../context";
import type { ShareLinkListOptions } from "../lib/shares/shareLinks";
import type { ImageRef } from "../lib/storage/keys";
import { hasScope } from "@risu/shared/apiKey";
import { createShareLinkSchema } from "@risu/shared/share";
import { currentUser } from "../lib/auth/permissions";
import { parseJsonBody } from "../lib/http/parseBody";
import { pathParam } from "../lib/http/pathParam";
import { imageNotFound, sendImage } from "../lib/images/sendImage";
import { toSharedRecipe } from "../lib/shares/sharedRecipe";
import { createShareLink, listMyShareLinks, listShareLinks, resolveShare, revokeShareLink } from "../lib/shares/shareLinks";
import { isSafeId } from "../lib/storage/keys";

/** Sessions see the addresses of their links; API keys only with the write scope */
const listOptions = (c: Context): ShareLinkListOptions => {
  const key = c.get("apiKey");
  return { showsUrls: !key || hasScope(key.scopes, "share_links:write") };
};

export function postShareLink(ctx: AppContext) {
  return async (c: Context) => c.json(createShareLink(ctx, currentUser(c), pathParam(c, "id"), createShareLinkSchema.parse((await parseJsonBody(c)) ?? {})), 201);
}

export function getShareLinks(ctx: AppContext) {
  return (c: Context) => c.json({ items: listShareLinks(ctx, currentUser(c), pathParam(c, "id"), listOptions(c)) });
}

export function deleteShareLink(ctx: AppContext) {
  return (c: Context) => {
    revokeShareLink(ctx, currentUser(c), pathParam(c, "id"), pathParam(c, "linkId"));
    return c.body(null, 204);
  };
}

export function getMyShareLinks(ctx: AppContext) {
  return (c: Context) => c.json({ items: listMyShareLinks(ctx, currentUser(c).id, listOptions(c)) });
}

export function getSharedRecipe(ctx: AppContext) {
  return (c: Context) => {
    const row = resolveShare(ctx, pathParam(c, "token"));
    // The content can change while the link lives, so clients and proxies must ask again
    c.header("Cache-Control", "private, no-store");
    return c.json(toSharedRecipe(ctx, pathParam(c, "token"), row));
  };
}

/** Images of a shared recipe: the token is the permission check, the recipe is never taken from the URL */
function serveShared(ctx: AppContext, ref: (c: Context, recipeId: string) => ImageRef) {
  return async (c: Context) => {
    const stepId = c.req.param("stepId");
    if (stepId !== undefined && !isSafeId(stepId)) {
      throw imageNotFound();
    }
    const row = resolveShare(ctx, pathParam(c, "token"));
    return sendImage(ctx, c, ref(c, row.id), true, false);
  };
}

export const getSharedCover = (ctx: AppContext) => serveShared(ctx, (_c, id) => ({ kind: "cover", recipeId: id }));
export const getSharedCoverThumb = (ctx: AppContext) => serveShared(ctx, (_c, id) => ({ kind: "cover-thumb", recipeId: id }));
export const getSharedStepPicture = (ctx: AppContext) => serveShared(ctx, (c, id) => ({ kind: "step", recipeId: id, stepId: pathParam(c, "stepId") }));
