import type { AppContext } from "../../context";
import type { OAuthGrantRow } from "../../db/schema";
import type { KeyAuth } from "../apiKeys/apiKeys";
import type { AuthUser } from "../auth/types";
import { Buffer } from "node:buffer";
import { createHash, createHmac, hkdfSync, randomBytes } from "node:crypto";
import { apiKeyScopeSchema } from "@risu/shared/apiKey";
import { eq, or } from "drizzle-orm";
import { oauthClients, oauthGrants, oauthRetiredRefreshTokens, user as userTable } from "../../db/schema";
import { keyAuthOf, oauthTokenPrefixes } from "../apiKeys/apiKeys";
import { isBanned } from "../auth/permissions";
import { hashToken } from "../invites/invites";
import { revokeGrant } from "./grants";
import { OAuthError } from "./oauthError";
import { noteCodeGrant, takeCode } from "./requests";

type Ctx = Pick<AppContext, "db" | "log" | "config">;

/** An access token lives an hour (never past the end of the access); the app gets a new one with its refresh token */
export const accessTokenLifetimeMs = 60 * 60 * 1000;

/**
 * How long the refresh token just replaced still gives the new pair: two parts of one app (two Claude Code windows
 * sharing stored tokens) may refresh at the same moment, and both should end up with the same working pair.
 * Later, that token or any older one coming back means it leaked, and the connection ends.
 */
export const refreshGraceMs = 30 * 1000;

const { access: accessTokenPrefix, refresh: refreshTokenPrefix } = oauthTokenPrefixes;

/** RFC 6749 section 5.1 */
export interface TokenResponse {
  access_token: string;
  token_type: "Bearer";
  expires_in: number;
  refresh_token: string;
  scope: string;
}

/** Whether a bearer secret has the shape of an access token (as opposed to an API key) */
export const looksLikeAccessToken = (secret: string) => secret.startsWith(accessTokenPrefix);

const invalidGrant = (description: string) => new OAuthError("invalid_grant", description);

/** RFC 7636: the verifier is 43 to 128 unreserved characters, and its SHA-256 in base64url is the challenge */
export function verifiesChallenge(verifier: string | undefined, challenge: string): boolean {
  if (!verifier || !/^[\w.~-]{43,128}$/.test(verifier)) {
    return false;
  }
  return createHash("sha256").update(verifier).digest("base64url") === challenge;
}

/**
 * The secrets of a token pair. After a refresh they are derived from the refresh token it replaced with a key from
 * the server secret, so the same old token gives the same pair again within the grace, and nobody can work out a
 * pair from a leaked old token without the server. The first pair of a connection is random.
 */
function pairSecrets(secret: string, previousRefreshToken?: string) {
  if (!previousRefreshToken) {
    return { access: randomBytes(32).toString("base64url"), refresh: randomBytes(32).toString("base64url") };
  }
  const key = Buffer.from(hkdfSync("sha256", secret, "", "oauth-refresh", 32));
  const derive = (label: string) => createHmac("sha256", key).update(`${label}:${previousRefreshToken}`).digest("base64url");
  return { access: derive("access"), refresh: derive("refresh") };
}

/** A token pair; the access token never outlives the access itself */
function newTokens(ctx: Pick<AppContext, "config">, grantEndsAt: Date | null, now: Date, previousRefreshToken?: string) {
  const secrets = pairSecrets(ctx.config.auth.secret, previousRefreshToken);
  const accessToken = `${accessTokenPrefix}${secrets.access}`;
  const refreshToken = `${refreshTokenPrefix}${secrets.refresh}`;
  const accessEnds = new Date(Math.min(now.getTime() + accessTokenLifetimeMs, grantEndsAt?.getTime() ?? Infinity));
  return {
    accessToken,
    refreshToken,
    accessEnds,
    columns: { accessTokenHash: hashToken(accessToken), accessTokenExpiresAt: accessEnds, refreshTokenHash: hashToken(refreshToken) },
  };
}

function tokenResponse(tokens: Pick<ReturnType<typeof newTokens>, "accessToken" | "refreshToken" | "accessEnds">, grant: Pick<OAuthGrantRow, "scopes">, now: Date): TokenResponse {
  return {
    access_token: tokens.accessToken,
    token_type: "Bearer",
    expires_in: Math.max(1, Math.floor((tokens.accessEnds.getTime() - now.getTime()) / 1000)),
    refresh_token: tokens.refreshToken,
    scope: grant.scopes.join(" "),
  };
}

function userOf(ctx: Pick<AppContext, "db">, userId: string): AuthUser | undefined {
  return ctx.db.select().from(userTable).where(eq(userTable.id, userId)).get() as AuthUser | undefined;
}

export interface CodeExchange {
  code?: string;
  redirect_uri?: string;
  client_id?: string;
  code_verifier?: string;
}

/**
 * `grant_type=authorization_code`. The code is used up on the first try whatever happens next, so a wrong verifier
 * cannot be retried, and a code that comes back ends the connection it made. Connecting an app again replaces what
 * it was allowed before and its old tokens.
 */
export function exchangeCode(ctx: Ctx, params: CodeExchange, now = new Date()): TokenResponse {
  if (!params.code || !params.client_id || !params.redirect_uri) {
    throw new OAuthError("invalid_request", "code, client_id, redirect_uri and code_verifier are required");
  }
  const taken = takeCode(ctx, params.code, now);
  if (taken && "reused" in taken) {
    const grant = taken.reused ? ctx.db.select().from(oauthGrants).where(eq(oauthGrants.id, taken.reused)).get() : undefined;
    if (grant) {
      revokeGrant(ctx, grant, "code reused");
      ctx.log.warn("mcp", "An MCP authorization code was used twice", { clientId: params.client_id, grantId: grant.id });
    }
  }
  if (!taken || "reused" in taken) {
    throw invalidGrant("The code is unknown, expired or was used");
  }
  const { request } = taken;
  if (request.clientId !== params.client_id || request.redirectUri !== params.redirect_uri) {
    throw invalidGrant("The code was issued to another client or redirect URI");
  }
  if (!verifiesChallenge(params.code_verifier, request.codeChallenge)) {
    throw invalidGrant("The code_verifier does not match the code_challenge");
  }
  const user = userOf(ctx, request.userId);
  if (!user || isBanned(user, now)) {
    throw invalidGrant("The account cannot be used");
  }
  const tokens = newTokens(ctx, request.accessEndsAt, now);
  const values = { scopes: request.scopes, expiresAt: request.accessEndsAt, redirectUri: request.redirectUri, ...tokens.columns };
  const grant = ctx.db
    .insert(oauthGrants)
    .values({ userId: request.userId, clientId: request.clientId, createdAt: now, ...values })
    .onConflictDoUpdate({ target: [oauthGrants.userId, oauthGrants.clientId], set: { ...values, createdAt: now, lastUsedAt: null } })
    .returning()
    .get();
  // Connecting again starts over: the tokens the earlier connection replaced no longer mean anything
  ctx.db.delete(oauthRetiredRefreshTokens).where(eq(oauthRetiredRefreshTokens.grantId, grant.id)).run();
  noteCodeGrant(ctx, request.id, grant.id);
  ctx.db.update(oauthClients).set({ connectedAt: now }).where(eq(oauthClients.id, request.clientId)).run();
  return tokenResponse(tokens, grant, now);
}

export interface RefreshParams {
  refresh_token?: string;
  client_id?: string;
  scope?: string;
}

/** The connection a refresh token belongs to, and when it was replaced if it is no longer the current one */
function grantOfRefreshToken(ctx: Pick<AppContext, "db">, hash: string): { grant: OAuthGrantRow; retiredAt?: Date } | undefined {
  const grant = ctx.db.select().from(oauthGrants).where(eq(oauthGrants.refreshTokenHash, hash)).get();
  if (grant) {
    return { grant };
  }
  const retired = ctx.db
    .select({ grant: oauthGrants, retiredAt: oauthRetiredRefreshTokens.retiredAt })
    .from(oauthRetiredRefreshTokens)
    .innerJoin(oauthGrants, eq(oauthGrants.id, oauthRetiredRefreshTokens.grantId))
    .where(eq(oauthRetiredRefreshTokens.tokenHash, hash))
    .get();
  return retired ?? undefined;
}

/**
 * `grant_type=refresh_token`, with rotation: both tokens are replaced, and the replaced refresh token is remembered.
 * The token replaced last gives the same new pair for `refreshGraceMs` (two refreshes at once both work). Any other
 * replaced token, or that one later, ends the connection: only a leaked copy would still be sent (RFC 9700 4.14.2).
 * A `scope` may only name scopes the connection has.
 */
export function refreshTokens(ctx: Ctx, params: RefreshParams, ip: string | undefined, now = new Date()): TokenResponse {
  // Anyone can send made-up tokens, so those only go to the debug log; a real token used wrongly is worth a warning
  const refused = (reason: string, grant?: OAuthGrantRow) => {
    ctx.log.log(grant ? "warn" : "debug", "mcp", "Refused an MCP refresh token", { reason, clientId: params.client_id, grantId: grant?.id, ip });
    return invalidGrant("The refresh token is invalid or expired");
  };
  if (!params.refresh_token || !params.client_id) {
    throw new OAuthError("invalid_request", "refresh_token and client_id are required");
  }
  const found = grantOfRefreshToken(ctx, hashToken(params.refresh_token));
  if (!found) {
    throw refused("unknown");
  }
  const { grant, retiredAt } = found;
  if (grant.clientId !== params.client_id) {
    throw refused("other client", grant);
  }
  const tokens = newTokens(ctx, grant.expiresAt, now, params.refresh_token);
  // Another part of the app refreshed with this token a moment ago: the pair it got is the one derived here
  const isJustReplaced = retiredAt && now.getTime() - retiredAt.getTime() <= refreshGraceMs && tokens.columns.refreshTokenHash === grant.refreshTokenHash;
  if (retiredAt && !isJustReplaced) {
    revokeGrant(ctx, grant, "refresh token reused");
    throw refused("reused after it was replaced", grant);
  }
  if (grant.expiresAt && grant.expiresAt <= now) {
    revokeGrant(ctx, grant, "ended");
    throw refused("access ended", grant);
  }
  const user = userOf(ctx, grant.userId);
  if (!user || isBanned(user, now)) {
    throw refused("account banned", grant);
  }
  if (params.scope) {
    const asked = params.scope.split(" ").filter(Boolean);
    if (asked.some((scope) => !apiKeyScopeSchema.safeParse(scope).success || !grant.scopes.includes(scope as never))) {
      throw new OAuthError("invalid_scope", "The scope asks for more than the user allowed");
    }
  }
  if (isJustReplaced) {
    return tokenResponse({ ...tokens, accessEnds: grant.accessTokenExpiresAt }, grant, now);
  }
  ctx.db.transaction((tx) => {
    tx.insert(oauthRetiredRefreshTokens).values({ tokenHash: grant.refreshTokenHash, grantId: grant.id, retiredAt: now }).run();
    tx.update(oauthGrants).set(tokens.columns).where(eq(oauthGrants.id, grant.id)).run();
  });
  return tokenResponse(tokens, grant, now);
}

/** RFC 7009: either token of a connection ends the whole connection. Unknown tokens, and other clients' tokens, are not an error. */
export function revokeToken(ctx: Ctx, token: string | undefined, clientId: string | undefined): void {
  if (!token) {
    throw new OAuthError("invalid_request", "token is required");
  }
  const hash = hashToken(token);
  const grant = ctx.db
    .select()
    .from(oauthGrants)
    .where(or(eq(oauthGrants.accessTokenHash, hash), eq(oauthGrants.refreshTokenHash, hash)))
    .get();
  if (grant && (!clientId || grant.clientId === clientId)) {
    revokeGrant(ctx, grant, "revoked by the app");
  }
}

/**
 * The user behind an access token, as for an API key: the connection's id stands in for the key id (rate limit)
 * and its scopes are read now, so a change in the settings applies to tokens already out.
 */
export function authenticateAccessToken(db: AppContext["db"], secret: string, now = new Date()): KeyAuth | null {
  if (!looksLikeAccessToken(secret)) {
    return null;
  }
  const grant = db.select().from(oauthGrants).where(eq(oauthGrants.accessTokenHash, hashToken(secret))).get();
  if (!grant || grant.accessTokenExpiresAt <= now) {
    return null;
  }
  return keyAuthOf(db, grant, now, () => db.update(oauthGrants).set({ lastUsedAt: now }).where(eq(oauthGrants.id, grant.id)).run());
}
