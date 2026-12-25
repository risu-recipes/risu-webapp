import type { Context } from "hono";
import type { AppContext } from "../context";
import { createCommunityInviteSchema, createCommunitySchema, joinCommunitySchema } from "@risu/shared/community";
import { currentUser } from "../lib/auth/permissions";
import { adminCommunities, checkAddress, createCommunity, inviteServer, joinCommunity, leaveCommunity, makeServerAdmin, previewCommunity, removeServer, toAdminCommunity } from "../lib/communities/adminCommunities";
import { communityOrThrow } from "../lib/communities/communities";
import { deleteCommunityInvite } from "../lib/communities/invites";
import { parseJsonBody } from "../lib/http/parseBody";
import { pathParam } from "../lib/http/pathParam";

export function getAdminCommunities(ctx: AppContext) {
  return (c: Context) => c.json(adminCommunities(ctx));
}

export function getAdminCommunity(ctx: AppContext) {
  return (c: Context) => c.json(toAdminCommunity(ctx, communityOrThrow(ctx, pathParam(c, "id"))));
}

export function getCommunityAddress(ctx: AppContext) {
  return async (c: Context) => c.json(await checkAddress(ctx));
}

export function postCommunity(ctx: AppContext) {
  return async (c: Context) => c.json(createCommunity(ctx, createCommunitySchema.parse(await parseJsonBody(c)).name), 201);
}

export function postPreview(ctx: AppContext) {
  return async (c: Context) => c.json(await previewCommunity(ctx, joinCommunitySchema.parse(await parseJsonBody(c)).link));
}

export function postJoin(ctx: AppContext) {
  return async (c: Context) => c.json(await joinCommunity(ctx, joinCommunitySchema.parse(await parseJsonBody(c)).link), 201);
}

export function postCommunityInvite(ctx: AppContext) {
  return async (c: Context) => c.json(inviteServer(ctx, pathParam(c, "id"), createCommunityInviteSchema.parse(await parseJsonBody(c)).label, currentUser(c).id), 201);
}

export function removeCommunityInvite(ctx: AppContext) {
  return (c: Context) => {
    deleteCommunityInvite(ctx, pathParam(c, "id"), pathParam(c, "inviteId"));
    return c.body(null, 204);
  };
}

export function postMakeServerAdmin(ctx: AppContext) {
  return async (c: Context) => c.json(await makeServerAdmin(ctx, pathParam(c, "id"), pathParam(c, "key")));
}

export function removeCommunityServer(ctx: AppContext) {
  return async (c: Context) => c.json(await removeServer(ctx, pathParam(c, "id"), pathParam(c, "key")));
}

export function postLeave(ctx: AppContext) {
  return async (c: Context) => {
    await leaveCommunity(ctx, pathParam(c, "id"));
    return c.body(null, 204);
  };
}
