import type { InviteCheck } from "@risu/shared/admin";
import type { Context } from "hono";
import type { AppContext } from "../context";
import { inviteInputSchema, inviteListQuerySchema } from "@risu/shared/admin";
import { currentUser } from "../lib/auth/permissions";
import { parseJsonBody } from "../lib/http/parseBody";
import { pathParam } from "../lib/http/pathParam";
import { createInviteAndMail, revokeOpenInvite } from "../lib/invites/adminInvites";
import { findOpenInvite, listInvites } from "../lib/invites/invites";
import { shownNameOf } from "../lib/users/owners";

export function postInvite(ctx: AppContext) {
  return async (c: Context) => {
    const body = inviteInputSchema.parse((await parseJsonBody(c)) ?? {});
    return c.json(await createInviteAndMail(ctx, currentUser(c).id, body), 201);
  };
}

export function getInvites(ctx: AppContext) {
  return (c: Context) => {
    const { status } = inviteListQuerySchema.parse(c.req.query());
    return c.json({ items: listInvites(ctx.db, status) });
  };
}

export function deleteInvite(ctx: AppContext) {
  return (c: Context) => c.json(revokeOpenInvite(ctx, pathParam(c, "id")));
}

/** Public: lets the registration page tell whether a link still works, for which email, and who sent it */
export function checkInvite(ctx: AppContext) {
  return (c: Context) => {
    const invite = findOpenInvite(ctx.db, pathParam(c, "token"));
    const check: InviteCheck = { valid: Boolean(invite), email: invite?.email ?? null, invitedBy: (invite && shownNameOf(ctx.db, invite.createdBy)) || null };
    return c.json(check);
  };
}
