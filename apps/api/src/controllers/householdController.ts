import type { Context } from "hono";
import type { AppContext } from "../context";
import { acceptHouseholdInviteSchema, acceptHouseholdLinkSchema, createHouseholdInviteSchema, createHouseholdSchema, handOverSchema, householdInviteeSearchSchema, updateHouseholdSchema } from "@risu/shared/household";
import { z } from "zod";
import { currentUser } from "../lib/auth/permissions";
import { acceptInviteById, acceptInviteByToken, createHouseholdInvite, declineInvite, listHouseholdInvites, listReceivedInvites, previewInvite, revokeHouseholdInvite, searchInvitees } from "../lib/households/householdInvites";
import { createHousehold, getHousehold, handOverManager, leaveHousehold, removeMember, updateHousehold } from "../lib/households/households";
import { parseJsonBody } from "../lib/http/parseBody";

const lookupQuery = z.object({ token: z.string().min(1).max(200) });
const param = (c: Context, name: string) => c.req.param(name) ?? "";

export function getMine(ctx: AppContext) {
  return (c: Context) => c.json({ household: getHousehold(ctx, currentUser(c).id) });
}

export function postHousehold(ctx: AppContext) {
  return async (c: Context) => c.json({ household: createHousehold(ctx, currentUser(c).id, createHouseholdSchema.parse(await parseJsonBody(c))) }, 201);
}

export function patchHousehold(ctx: AppContext) {
  return async (c: Context) => c.json({ household: updateHousehold(ctx, currentUser(c).id, updateHouseholdSchema.parse(await parseJsonBody(c))) });
}

export function postLeave(ctx: AppContext) {
  return (c: Context) => {
    leaveHousehold(ctx, currentUser(c).id);
    return c.body(null, 204);
  };
}

export function deleteMember(ctx: AppContext) {
  return (c: Context) => c.json({ household: removeMember(ctx, currentUser(c).id, param(c, "userId")) });
}

export function postManager(ctx: AppContext) {
  return async (c: Context) => c.json({ household: handOverManager(ctx, currentUser(c).id, handOverSchema.parse(await parseJsonBody(c)).userId) });
}

export function getInvites(ctx: AppContext) {
  return (c: Context) => c.json({ invites: listHouseholdInvites(ctx, currentUser(c).id) });
}

export function getInvitees(ctx: AppContext) {
  return (c: Context) => c.json({ users: searchInvitees(ctx, currentUser(c).id, householdInviteeSearchSchema.parse(c.req.query()).query) });
}

export function postInvite(ctx: AppContext) {
  return async (c: Context) => {
    const input = createHouseholdInviteSchema.parse((await parseJsonBody(c)) ?? {});
    return c.json({ invite: createHouseholdInvite(ctx, currentUser(c).id, input, { requireTarget: Boolean(c.get("apiKey")) }) }, 201);
  };
}

export function deleteInvite(ctx: AppContext) {
  return (c: Context) => {
    revokeHouseholdInvite(ctx, currentUser(c).id, param(c, "id"));
    return c.body(null, 204);
  };
}

export function getReceived(ctx: AppContext) {
  return (c: Context) => c.json({ invites: listReceivedInvites(ctx.db, currentUser(c)) });
}

export function getLookup(ctx: AppContext) {
  return (c: Context) => c.json({ invite: previewInvite(ctx.db, currentUser(c), lookupQuery.parse(c.req.query()).token) });
}

export function postAcceptByToken(ctx: AppContext) {
  return async (c: Context) => c.json({ household: acceptInviteByToken(ctx, currentUser(c), acceptHouseholdLinkSchema.parse(await parseJsonBody(c)).token) });
}

export function postAccept(ctx: AppContext) {
  return async (c: Context) => {
    acceptHouseholdInviteSchema.parse(await parseJsonBody(c));
    return c.json({ household: acceptInviteById(ctx, currentUser(c), param(c, "id")) });
  };
}

export function postDecline(ctx: AppContext) {
  return (c: Context) => {
    declineInvite(ctx, currentUser(c), param(c, "id"));
    return c.body(null, 204);
  };
}
