import type { DbCtx, ServiceCtx } from "../../context";
import type { OAuthClientRow } from "../../db/schema";
import { randomBytes } from "node:crypto";
import { dayMs } from "@risu/shared/calendarDate";
import { and, eq, isNull, lt, notExists } from "drizzle-orm";
import { z } from "zod";
import { oauthClients, oauthGrants } from "../../db/schema";
import { OAuthError } from "./oauthError";

export const unusedClientMs = dayMs;

/** Longest redirect URI and `state` taken; real ones are far shorter */
export const maxRedirectUriLength = 2000;

const loopbackHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * RFC 8252 7.1 private-use schemes (`com.example.app:`). Schemes without a dot are often system handlers, so
 * only those of known MCP clients are allowed
 */
const privateUseScheme = /^[a-z][\w+-]*(?:\.[\w+-]+)+:$/i;
const knownAppSchemes = new Set(["cursor:", "vscode:", "vscode-insiders:", "windsurf:"]);
const forbiddenSchemes = new Set(["javascript:", "data:", "file:", "blob:", "vbscript:", "about:", "http:", "https:", "ws:", "wss:", "ftp:", "mailto:", "tel:"]);

const isLoopbackHttp = (url: URL) => url.protocol === "http:" && loopbackHosts.has(url.hostname);

/** https anywhere, http only to this machine, or an app scheme (RFC 8252); no fragment or credentials */
export function isAllowedRedirectUri(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (raw.length > maxRedirectUriLength || url.hash || raw.includes("#") || url.username || url.password) {
    return false;
  }
  if (url.protocol === "https:" || isLoopbackHttp(url)) {
    return true;
  }
  const protocol = url.protocol.toLowerCase();
  return (privateUseScheme.test(protocol) || knownAppSchemes.has(protocol)) && !forbiddenSchemes.has(protocol);
}

/** Exact match, except loopback may use any port and any loopback host name (RFC 8252 7.3) */
export function redirectMatches(registered: string, requested: string): boolean {
  if (registered === requested) {
    return true;
  }
  try {
    const a = new URL(registered);
    const b = new URL(requested);
    return isLoopbackHttp(a) && isLoopbackHttp(b) && a.pathname === b.pathname && a.search === b.search && !b.hash && !b.username && !b.password;
  } catch {
    return false;
  }
}

export function redirectTargetOf(redirectUri: string): string {
  const url = new URL(redirectUri);
  if (url.protocol === "https:" || url.protocol === "http:") {
    return url.host;
  }
  return url.host ? `${url.protocol}//${url.host}` : url.protocol;
}

const supportedGrantTypes = ["authorization_code", "refresh_token"];

// RFC 7591. Unknown metadata is ignored; what we do not support is refused rather than silently dropped
const registrationSchema = z.looseObject({
  redirect_uris: z.array(z.string().max(maxRedirectUriLength)).min(1).max(10),
  client_name: z.string().max(100).optional(),
  grant_types: z.array(z.string()).optional(),
  response_types: z.array(z.string()).optional(),
  token_endpoint_auth_method: z.string().optional(),
});

export interface RegisteredClient {
  client_id: string;
  client_id_issued_at: number;
  client_name: string;
  redirect_uris: string[];
  grant_types: string[];
  response_types: string[];
  token_endpoint_auth_method: "none";
}

/** Strips control and format characters: bidi overrides and zero-width ones can spoof names. */
export function clientNameOf(name: string | undefined, redirectUri: string): string {
  const cleaned = name
    ?.replaceAll(/[\p{Cc}\p{Cf}\u2028\u2029]/gu, "")
    .replaceAll(/\s+/g, " ")
    .trim();
  return cleaned || redirectTargetOf(redirectUri);
}

/** Dynamic client registration. All clients are public (no secret); PKCE protects the codes. */
export function registerClient(ctx: ServiceCtx, body: unknown, ip: string | undefined, now = new Date()): RegisteredClient {
  const parsed = registrationSchema.safeParse(body);
  if (!parsed.success) {
    throw new OAuthError("invalid_client_metadata", "The registration needs redirect_uris and may have a client_name of up to 100 characters");
  }
  const input = parsed.data;
  if (!input.redirect_uris.every(isAllowedRedirectUri)) {
    throw new OAuthError("invalid_redirect_uri", "Redirect URIs must use https, http to this machine or the app's own scheme, and have no fragment");
  }
  if (input.grant_types?.some((type) => !supportedGrantTypes.includes(type))) {
    throw new OAuthError("invalid_client_metadata", "Only the authorization_code and refresh_token grant types are supported");
  }
  if (input.response_types?.some((type) => type !== "code")) {
    throw new OAuthError("invalid_client_metadata", "Only the code response type is supported");
  }
  pruneUnusedClients(ctx, now);
  const row = ctx.db
    .insert(oauthClients)
    .values({ id: randomBytes(16).toString("base64url"), name: clientNameOf(input.client_name, input.redirect_uris[0]), redirectUris: [...new Set(input.redirect_uris)], createdAt: now })
    .returning()
    .get();
  ctx.log.info("mcp", "An MCP client registered", { clientId: row.id, clientName: row.name, ip });
  return {
    client_id: row.id,
    client_id_issued_at: Math.floor(row.createdAt.getTime() / 1000),
    client_name: row.name,
    redirect_uris: row.redirectUris,
    grant_types: supportedGrantTypes,
    response_types: ["code"],
    token_endpoint_auth_method: "none",
  };
}

/** Anyone may register, so unused clients go. Once connected they stay: apps reuse their client id. */
export function pruneUnusedClients(ctx: DbCtx, now = new Date()): void {
  ctx.db
    .delete(oauthClients)
    .where(
      and(
        lt(oauthClients.createdAt, new Date(now.getTime() - unusedClientMs)),
        isNull(oauthClients.connectedAt),
        notExists(ctx.db.select({ id: oauthGrants.id }).from(oauthGrants).where(eq(oauthGrants.clientId, oauthClients.id)))
      )
    )
    .run();
}

export function findClient(ctx: DbCtx, id: string | undefined): OAuthClientRow | undefined {
  return id ? ctx.db.select().from(oauthClients).where(eq(oauthClients.id, id)).get() : undefined;
}
