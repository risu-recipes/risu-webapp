import type { Context } from "hono";
import type { AppContext } from "../context";
import { acceptHouseholdInviteSchema, acceptHouseholdLinkSchema, createHouseholdInviteSchema, createHouseholdSchema, handOverSchema, householdInviteeSearchSchema, householdLinkSchema, updateHouseholdSchema } from "@risu/shared/household";
import { currentUser } from "../lib/auth/permissions";
import { createHouseholdInvite, listHouseholdInvites, revokeHouseholdInvite } from "../lib/households/householdInvites";
import { createHousehold, getHousehold, handOverManager, leaveHousehold, removeMember, updateHousehold } from "../lib/households/households";
import { searchInvitees } from "../lib/households/invitees";
import { acceptInviteById, acceptInviteByToken, declineInvite, listReceivedInvites, previewInvite } from "../lib/households/receivedInvites";
import { parseJsonBody } from "../lib/http/parseBody";
import { pathParam } from "../lib/http/pathParam";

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
  return (c: Context) => c.json({ household: removeMember(ctx, currentUser(c).id, pathParam(c, "userId")) });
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
    revokeHouseholdInvite(ctx, currentUser(c).id, pathParam(c, "id"));
    return c.body(null, 204);
  };
}

export function getReceived(ctx: AppContext) {
  return (c: Context) => c.json({ invites: listReceivedInvites(ctx.db, currentUser(c)) });
}

export function getLookup(ctx: AppContext) {
  return (c: Context) => c.json({ invite: previewInvite(ctx.db, currentUser(c), householdLinkSchema.parse(c.req.query()).token) });
}

export function postAcceptByToken(ctx: AppContext) {
  return async (c: Context) => c.json({ household: acceptInviteByToken(ctx, currentUser(c), acceptHouseholdLinkSchema.parse(await parseJsonBody(c)).token) });
}

export function postAccept(ctx: AppContext) {
  return async (c: Context) => {
    acceptHouseholdInviteSchema.parse(await parseJsonBody(c));
    return c.json({ household: acceptInviteById(ctx, currentUser(c), pathParam(c, "id")) });
  };
}

export function postDecline(ctx: AppContext) {
  return (c: Context) => {
    declineInvite(ctx, currentUser(c), pathParam(c, "id"));
    return c.body(null, 204);
  };
}
