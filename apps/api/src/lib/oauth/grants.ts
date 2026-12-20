import type { ConnectedApp, GrantUpdate } from "@risu/shared/mcpAccess";
import type { AppContext } from "../../context";
import type { OAuthClientRow, OAuthGrantRow } from "../../db/schema";
import type { AuthUser } from "../auth/types";
import { isAdminScope } from "@risu/shared/apiKey";
import { accessEndsAt } from "@risu/shared/mcpAccess";
import { and, asc, eq, isNotNull, lte, sql } from "drizzle-orm";
import { oauthClients, oauthGrants } from "../../db/schema";
import { isAdmin } from "../auth/permissions";
import { CodedHttpException } from "../http/errors";
import { redirectTargetOf } from "./clients";

type Ctx = Pick<AppContext, "db" | "log">;

/** Why a connection ended, for the log */
export type RevokeReason = "disconnected" | "ended" | "revoked by the app" | "banned" | "logged out everywhere" | "password changed" | "code reused" | "refresh token reused";

/** Deletes a connection; its tokens stop working with it (they only work at the MCP endpoint, which keeps no streams open) */
export function revokeGrant(ctx: Ctx, grant: Pick<OAuthGrantRow, "id" | "userId" | "clientId">, reason: RevokeReason): void {
  ctx.db.delete(oauthGrants).where(eq(oauthGrants.id, grant.id)).run();
  ctx.log.info("mcp", "MCP access revoked", { userId: grant.userId, clientId: grant.clientId, reason });
}

/** Every connected AI of a user goes: a ban, a new password or "log out everywhere". Deleting the account removes them with it. */
export function revokeAllGrants(ctx: Ctx, userId: string, reason: RevokeReason): void {
  for (const grant of ctx.db.select().from(oauthGrants).where(eq(oauthGrants.userId, userId)).all()) {
    revokeGrant(ctx, grant, reason);
  }
}

/** A connected AI that was not used for this long is disconnected; connecting again takes one step */
export const grantIdleDays = 180;

/** Deletes the grants nobody used for `grantIdleDays` (never used: counted from when they were made); returns how many */
export function deleteIdleGrants(ctx: Ctx, now = new Date()): number {
  const cutoff = now.getTime() - grantIdleDays * 24 * 60 * 60 * 1000;
  const idle = ctx.db
    .select()
    .from(oauthGrants)
    .where(lte(sql`coalesce(${oauthGrants.lastUsedAt}, ${oauthGrants.createdAt})`, cutoff))
    .all();
  for (const grant of idle) {
    ctx.db.delete(oauthGrants).where(eq(oauthGrants.id, grant.id)).run();
    ctx.log.info("mcp", "MCP access ended after being unused", { userId: grant.userId, clientId: grant.clientId, idleDays: grantIdleDays });
  }
  return idle.length;
}

/** Cleans up now and then daily; returns the function that stops it */
export function startGrantCleanup(ctx: Ctx, intervalMs = 24 * 60 * 60 * 1000): () => void {
  const run = () => {
    try {
      deleteIdleGrants(ctx);
    } catch (error) {
      ctx.log.error("mcp", "Cleaning up unused MCP access failed", { error });
    }
  };
  run();
  const timer = setInterval(run, intervalMs);
  return () => clearInterval(timer);
}

function toConnectedApp(row: OAuthGrantRow, client: Pick<OAuthClientRow, "name">): ConnectedApp {
  return {
    id: row.id,
    clientName: client.name,
    redirectHost: redirectTargetOf(row.redirectUri),
    scopes: row.scopes,
    expiresAt: row.expiresAt?.toISOString() ?? null,
    lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

/** The user's connected AIs, oldest first; ended ones are cleared away here, since nothing can use them any more */
export function listGrants(ctx: Pick<AppContext, "db">, userId: string, now = new Date()): ConnectedApp[] {
  ctx.db
    .delete(oauthGrants)
    .where(and(eq(oauthGrants.userId, userId), isNotNull(oauthGrants.expiresAt), lte(oauthGrants.expiresAt, now)))
    .run();
  return ctx.db
    .select({ grant: oauthGrants, client: { name: oauthClients.name } })
    .from(oauthGrants)
    .innerJoin(oauthClients, eq(oauthClients.id, oauthGrants.clientId))
    .where(eq(oauthGrants.userId, userId))
    .orderBy(asc(oauthGrants.createdAt))
    .all()
    .map(({ grant, client }) => toConnectedApp(grant, client));
}

function findGrant(ctx: Pick<AppContext, "db">, userId: string, id: string) {
  const found = ctx.db
    .select({ grant: oauthGrants, client: { name: oauthClients.name } })
    .from(oauthGrants)
    .innerJoin(oauthClients, eq(oauthClients.id, oauthGrants.clientId))
    .where(and(eq(oauthGrants.id, id), eq(oauthGrants.userId, userId)))
    .get();
  if (!found) {
    throw new CodedHttpException(404, "not_found", "No such connected AI");
  }
  return found;
}

/** New permissions (and end, if given) without connecting again; tokens already out get them on their next request */
export function updateGrant(ctx: Ctx, user: AuthUser, id: string, input: GrantUpdate, now = new Date()): ConnectedApp {
  const { grant, client } = findGrant(ctx, user.id, id);
  if (!isAdmin(user) && input.scopes.some(isAdminScope)) {
    throw new CodedHttpException(403, "forbidden", "Only admins can allow admin scopes");
  }
  const expiresAt = input.days === undefined ? grant.expiresAt : accessEndsAt(input.days, now);
  if (!expiresAt && input.scopes.some(isAdminScope)) {
    throw new CodedHttpException(400, "validation_failed", "Access with admin scopes needs an end");
  }
  const updated = ctx.db.update(oauthGrants).set({ scopes: input.scopes, expiresAt }).where(eq(oauthGrants.id, id)).returning().get();
  ctx.log.info("mcp", "MCP access changed", { userId: user.id, clientId: grant.clientId, scopes: input.scopes, expiresAt });
  return toConnectedApp(updated, client);
}

export function disconnectGrant(ctx: Ctx, userId: string, id: string): void {
  revokeGrant(ctx, findGrant(ctx, userId, id).grant, "disconnected");
}
