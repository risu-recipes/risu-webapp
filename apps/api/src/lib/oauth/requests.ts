import type { ApiKeyScope } from "@risu/shared/apiKey";
import type { ConnectErrorReason, ConnectRequest, ConsentInput, ConsentResult, DenyResult } from "@risu/shared/mcpAccess";
import type { DbConfigCtx, DbCtx, ServiceCtx } from "../../context";
import type { OAuthRequestRow } from "../../db/schema";
import type { AuthUser } from "../auth/types";
import { accessEndsAt } from "@risu/shared/mcpAccess";
import { and, eq, gt, isNull, lt } from "drizzle-orm";
import { oauthClients, oauthRequests } from "../../db/schema";
import { assertMayGiveScopes } from "../apiKeys/apiKeys";
import { hashToken, newToken } from "../crypto/tokens";
import { CodedHttpException } from "../http/errors";
import { findClient, maxRedirectUriLength, redirectMatches, redirectTargetOf } from "./clients";
import { isOAuthEnabled, oauthUrls } from "./metadata";

/** Leaves time to log in (second factor or provider) and choose */
export const requestLifetimeMs = 30 * 60 * 1000;
/** The spec allows at most 10 minutes */
export const codeLifetimeMs = 10 * 60 * 1000;

/** An S256 challenge is a base64url SHA-256: 43 characters without padding */
const s256Challenge = /^[\w-]{43}$/;

export type AuthorizeOutcome =
  | { kind: "errorPage"; reason: ConnectErrorReason } |
  { kind: "consent"; to: string };

/** `iss` lets the app check who answered (RFC 9207) */
function redirectWith(ctx: ServiceCtx, redirectUri: string, params: Record<string, string | null | undefined>): string {
  const url = new URL(redirectUri);
  for (const [name, value] of Object.entries(params)) {
    if (value != null) {
      url.searchParams.set(name, value);
    }
  }
  url.searchParams.set("iss", oauthUrls(ctx.config).issuer);
  return url.toString();
}

const sameResource = (a: string, b: string) => a.replace(/\/+$/, "") === b.replace(/\/+$/, "");

/** Longest `state` kept; it only has to be unguessable */
export const maxStateLength = 1024;

/**
 * Errors never redirect to the app: anyone can register any https URI, so that would be an open redirector (RFC
 * 9700 4.11.2).
 */
export function startAuthorization(ctx: ServiceCtx, query: Record<string, string | undefined>, now = new Date()): AuthorizeOutcome {
  const urls = oauthUrls(ctx.config);
  if (!isOAuthEnabled(ctx.config)) {
    return { kind: "errorPage", reason: "mcp_disabled" };
  }
  const client = findClient(ctx, query.client_id);
  if (!client) {
    return { kind: "errorPage", reason: "invalid_client" };
  }
  const redirectUri = query.redirect_uri;
  if (!redirectUri || redirectUri.length > maxRedirectUriLength || !client.redirectUris.some((registered) => redirectMatches(registered, redirectUri))) {
    return { kind: "errorPage", reason: "invalid_redirect" };
  }
  // Usually the person added the MCP address under another host name than the configured one
  if (query.resource && !sameResource(query.resource, urls.resource)) {
    return { kind: "errorPage", reason: "invalid_resource" };
  }
  const isValid =
    query.response_type === "code" &&
    query.code_challenge_method === "S256" &&
    s256Challenge.test(query.code_challenge ?? "") &&
    (query.state ?? "").length <= maxStateLength;
  if (!isValid) {
    return { kind: "errorPage", reason: "invalid_request" };
  }
  ctx.db.delete(oauthRequests).where(lt(oauthRequests.expiresAt, now)).run();
  const id = newToken();
  ctx.db
    .insert(oauthRequests)
    .values({ id, clientId: client.id, redirectUri, codeChallenge: query.code_challenge!, state: query.state ?? null, expiresAt: new Date(now.getTime() + requestLifetimeMs) })
    .run();
  return { kind: "consent", to: urls.consentPage(id) };
}

/** Only requests still awaiting consent; pages show "expired" otherwise */
function openRequest(ctx: DbConfigCtx, id: string, now: Date) {
  if (!isOAuthEnabled(ctx.config)) {
    throw new CodedHttpException(404, "mcp_disabled", "Connecting AIs is turned off on this server");
  }
  const found = ctx.db
    .select({ request: oauthRequests, clientName: oauthClients.name })
    .from(oauthRequests)
    .innerJoin(oauthClients, eq(oauthClients.id, oauthRequests.clientId))
    .where(and(eq(oauthRequests.id, id), gt(oauthRequests.expiresAt, now), isNull(oauthRequests.codeHash)))
    .get();
  if (!found) {
    throw new CodedHttpException(404, "not_found", "This connection request has expired or was used");
  }
  return found;
}

export function connectRequest(ctx: DbConfigCtx, id: string, now = new Date()): ConnectRequest {
  const { request, clientName } = openRequest(ctx, id, now);
  return { clientName, redirectHost: redirectTargetOf(request.redirectUri) };
}

/** Only admins may allow admin scopes; admin status is rechecked on every use. */
export function consent(ctx: ServiceCtx, id: string, user: AuthUser, input: ConsentInput, now = new Date()): ConsentResult {
  const { request, clientName } = openRequest(ctx, id, now);
  assertMayGiveScopes(user, input.scopes);
  const code = newToken();
  const endsAt = accessEndsAt(input.days, now);
  const updated = ctx.db
    .update(oauthRequests)
    .set({ userId: user.id, scopes: input.scopes, accessEndsAt: endsAt, codeHash: hashToken(code), expiresAt: new Date(now.getTime() + codeLifetimeMs) })
    .where(and(eq(oauthRequests.id, id), isNull(oauthRequests.codeHash)))
    .returning({ id: oauthRequests.id })
    .all();
  if (updated.length === 0) {
    throw new CodedHttpException(404, "not_found", "This connection request has expired or was used");
  }
  ctx.log.info("mcp", "MCP access allowed", { userId: user.id, clientId: request.clientId, scopes: input.scopes, expiresAt: endsAt });
  return {
    redirectTo: redirectWith(ctx, request.redirectUri, { code, state: request.state }),
    redirectHost: redirectTargetOf(request.redirectUri),
    clientName,
    scopes: input.scopes,
    expiresAt: endsAt?.toISOString() ?? null,
  };
}

/** Works signed out too, as the login page also offers Cancel */
export function deny(ctx: ServiceCtx, id: string, userId: string | undefined, now = new Date()): DenyResult {
  const { request } = openRequest(ctx, id, now);
  ctx.db.delete(oauthRequests).where(eq(oauthRequests.id, id)).run();
  ctx.log.info("mcp", "MCP access denied", { userId, clientId: request.clientId });
  return { redirectTo: redirectWith(ctx, request.redirectUri, { error: "access_denied", error_description: "The user did not allow access", state: request.state }) };
}

export type CodeRequest = OAuthRequestRow & { userId: string; scopes: ApiKeyScope[] };

/** Single use. A reused code returns `reused`, the grant to end (OAuth 2.1 4.1.3). */
export function takeCode(ctx: DbCtx, code: string, now = new Date()): { request: CodeRequest } | { reused: string | null } | null {
  const codeHash = hashToken(code);
  const row = ctx.db
    .update(oauthRequests)
    .set({ usedAt: now })
    .where(and(eq(oauthRequests.codeHash, codeHash), isNull(oauthRequests.usedAt)))
    .returning()
    .get();
  if (!row) {
    const used = ctx.db.select({ grantId: oauthRequests.grantId }).from(oauthRequests).where(eq(oauthRequests.codeHash, codeHash)).get();
    return used ? { reused: used.grantId } : null;
  }
  if (row.expiresAt <= now || !row.userId || !row.scopes) {
    return null;
  }
  return { request: row as CodeRequest };
}

/** Notes the connection a code made, so a second use of the code can end it */
export function noteCodeGrant(ctx: DbCtx, requestId: string, grantId: string): void {
  ctx.db.update(oauthRequests).set({ grantId }).where(eq(oauthRequests.id, requestId)).run();
}
