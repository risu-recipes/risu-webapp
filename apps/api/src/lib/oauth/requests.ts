import type { ApiKeyScope } from "@risu/shared/apiKey";
import type { ConnectErrorReason, ConnectRequest, ConsentInput, ConsentResult, DenyResult } from "@risu/shared/mcpAccess";
import type { AppContext } from "../../context";
import type { OAuthRequestRow } from "../../db/schema";
import type { AuthUser } from "../auth/types";
import { randomBytes } from "node:crypto";
import { isAdminScope } from "@risu/shared/apiKey";
import { accessEndsAt } from "@risu/shared/mcpAccess";
import { and, eq, gt, isNull, lt } from "drizzle-orm";
import { oauthClients, oauthRequests } from "../../db/schema";
import { isAdmin } from "../auth/permissions";
import { CodedHttpException } from "../http/errors";
import { hashToken } from "../invites/invites";
import { findClient, maxRedirectUriLength, redirectMatches, redirectTargetOf } from "./clients";
import { isOAuthEnabled, oauthUrls } from "./metadata";

type Ctx = Pick<AppContext, "db" | "config" | "log">;

/** Time to log in (with a second factor or at a provider) and choose before the request runs out */
export const requestLifetimeMs = 30 * 60 * 1000;
/** Codes are exchanged by the app right away; the spec allows at most 10 minutes */
export const codeLifetimeMs = 10 * 60 * 1000;

/** An S256 challenge is a base64url SHA-256: 43 characters without padding */
const s256Challenge = /^[\w-]{43}$/;

export type AuthorizeOutcome =
  /** Something is wrong with the request: our page explains, and the browser stays here */
  | { kind: "errorPage"; reason: ConnectErrorReason } |
  /** On to the consent page */
  { kind: "consent"; to: string };

/** The redirect URI with the OAuth answer added; `iss` lets the app check who answered (RFC 9207) */
function redirectWith(ctx: Pick<AppContext, "config">, redirectUri: string, params: Record<string, string | null | undefined>): string {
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
 * `GET /oauth/authorize`: checks what the app sent and keeps it as a request, then the browser goes on to the consent
 * page. Nothing wrong is sent back to the app: anyone can register a client with any https address, so an automatic
 * redirect from here would make this server an open redirector (RFC 9700 4.11.2). Only the person's own Allow or
 * Cancel on the consent page sends the browser to the app. A spec-following client never sees the error page.
 */
export function startAuthorization(ctx: Ctx, query: Record<string, string | undefined>, now = new Date()): AuthorizeOutcome {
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
  const id = randomBytes(32).toString("base64url");
  ctx.db
    .insert(oauthRequests)
    .values({ id, clientId: client.id, redirectUri, codeChallenge: query.code_challenge!, state: query.state ?? null, expiresAt: new Date(now.getTime() + requestLifetimeMs) })
    .run();
  return { kind: "consent", to: urls.consentPage(id) };
}

/** A request that still waits for the consent, with its client; the pages show "expired" for anything else */
function openRequest(ctx: Pick<AppContext, "db" | "config">, id: string, now: Date) {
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

export function connectRequest(ctx: Pick<AppContext, "db" | "config">, id: string, now = new Date()): ConnectRequest {
  const { request, clientName } = openRequest(ctx, id, now);
  return { clientName, redirectHost: redirectTargetOf(request.redirectUri) };
}

/**
 * The person allowed access: the request gets their choice and a code, and the browser goes back to the app with
 * it. Only admins may allow admin scopes; whether they are still admins is checked again whenever the scopes are used.
 */
export function consent(ctx: Ctx, id: string, user: AuthUser, input: ConsentInput, now = new Date()): ConsentResult {
  const { request, clientName } = openRequest(ctx, id, now);
  if (!isAdmin(user) && input.scopes.some(isAdminScope)) {
    throw new CodedHttpException(403, "forbidden", "Only admins can allow admin scopes");
  }
  const code = randomBytes(32).toString("base64url");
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

/** Cancel: the request goes, and the app hears `access_denied`. Works signed out too (the login page offers it). */
export function deny(ctx: Ctx, id: string, userId: string | undefined, now = new Date()): DenyResult {
  const { request } = openRequest(ctx, id, now);
  ctx.db.delete(oauthRequests).where(eq(oauthRequests.id, id)).run();
  ctx.log.info("mcp", "MCP access denied", { userId, clientId: request.clientId });
  return { redirectTo: redirectWith(ctx, request.redirectUri, { error: "access_denied", error_description: "The user did not allow access", state: request.state }) };
}

export type CodeRequest = OAuthRequestRow & { userId: string; scopes: ApiKeyScope[] };

/**
 * Marks the code used, so it works once, and returns its request. A code that comes back after it was used gives
 * `reused` with the connection it made, which then ends (OAuth 2.1 4.1.3: someone else has the code).
 */
export function takeCode(ctx: Pick<AppContext, "db">, code: string, now = new Date()): { request: CodeRequest } | { reused: string | null } | null {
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
export function noteCodeGrant(ctx: Pick<AppContext, "db">, requestId: string, grantId: string): void {
  ctx.db.update(oauthRequests).set({ grantId }).where(eq(oauthRequests.id, requestId)).run();
}
