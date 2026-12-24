import type { Context } from "hono";
import type { AppContext } from "../context";
import { banInputSchema, userListQuerySchema, userRoleInputSchema } from "@risu/shared/admin";
import { banUser, changeRole, createResetLink, listUsers, loadAdminUser, markEmailVerified, removeUser, revokeSessions, turnOffTwoFactor, unbanUser } from "../lib/admin/users";
import { currentUser } from "../lib/auth/permissions";
import { parseJsonBody } from "../lib/http/parseBody";
import { pathParam } from "../lib/http/pathParam";

export function getUsers(ctx: AppContext) {
  return (c: Context) => c.json(listUsers(ctx, userListQuerySchema.parse(c.req.query())));
}

export function getUser(ctx: AppContext) {
  return (c: Context) => c.json(loadAdminUser(ctx, pathParam(c, "id")));
}

export function putRole(ctx: AppContext) {
  return async (c: Context) => c.json(await changeRole(ctx, pathParam(c, "id"), userRoleInputSchema.parse(await parseJsonBody(c)).role));
}

export function postBan(ctx: AppContext) {
  return async (c: Context) => {
    const body = banInputSchema.parse((await parseJsonBody(c)) ?? {});
    const expiresAt = body.expiresAt ? new Date(body.expiresAt) : undefined;
    return c.json(await banUser(ctx, currentUser(c).id, pathParam(c, "id"), { reason: body.reason, expiresAt }));
  };
}

export function postUnban(ctx: AppContext) {
  return async (c: Context) => c.json(await unbanUser(ctx, pathParam(c, "id")));
}

export function postVerifyEmail(ctx: AppContext) {
  return async (c: Context) => c.json(await markEmailVerified(ctx, pathParam(c, "id")));
}

export function postTurnOffTwoFactor(ctx: AppContext) {
  return (c: Context) => c.json(turnOffTwoFactor(ctx, currentUser(c).id, pathParam(c, "id")));
}

export function deleteUser(ctx: AppContext) {
  return async (c: Context) => {
    await removeUser(ctx, currentUser(c).id, pathParam(c, "id"));
    return c.body(null, 204);
  };
}

export function postResetLink(ctx: AppContext) {
  return async (c: Context) => c.json(await createResetLink(ctx, pathParam(c, "id")), 201);
}

export function postRevokeSessions(ctx: AppContext) {
  return async (c: Context) => {
    await revokeSessions(ctx, pathParam(c, "id"));
    return c.body(null, 204);
  };
}
