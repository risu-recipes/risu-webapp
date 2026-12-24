import type { Context, MiddlewareHandler } from "hono";
import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { consentInputSchema, grantUpdateSchema } from "@risu/shared/mcpAccess";
import { currentUser } from "../lib/auth/permissions";
import { appOrigin } from "../lib/config/appUrl";
import { CodedHttpException } from "../lib/http/errors";
import { parseJsonBody } from "../lib/http/parseBody";
import { pathParam } from "../lib/http/pathParam";
import { readSettings } from "../lib/instance/settings";
import { registerClient } from "../lib/oauth/clients";
import { disconnectGrant, listGrants, updateGrant } from "../lib/oauth/grants";
import { authorizationServerMetadata, isOAuthEnabled, oauthUrls, protectedResourceMetadata, wwwAuthenticate } from "../lib/oauth/metadata";
import { OAuthError } from "../lib/oauth/oauthError";
import { connectRequest, consent, deny, startAuthorization } from "../lib/oauth/requests";
import { exchangeCode, refreshTokens, revokeToken } from "../lib/oauth/tokens";

/** Answers of the token endpoints must not be cached (RFC 6749 5.1) */
function oauthJson(c: Context, body: unknown, status: 200 | 201 = 200) {
  c.header("Cache-Control", "no-store");
  c.header("Pragma", "no-cache");
  return c.json(body, status);
}

/** Runs an OAuth endpoint: refuses while connecting AIs is off, and answers failures in the OAuth error format */
function oauthEndpoint(ctx: AppContext, run: (c: Context<AppEnv>) => Promise<Response>) {
  return async (c: Context<AppEnv>) => {
    try {
      if (!isOAuthEnabled(ctx.config)) {
        throw new OAuthError("access_denied", "Connecting AIs is turned off on this server", 403);
      }
      return await run(c);
    } catch (error) {
      if (error instanceof OAuthError) {
        c.header("Cache-Control", "no-store");
        if (error.status === 401) {
          // RFC 6749 5.2: a failed client authentication names the scheme the client may use
          c.header("WWW-Authenticate", "Basic realm=\"oauth\"");
        }
        return c.json(error.toJSON(), error.status);
      }
      throw error;
    }
  };
}

/** The parameters of a form (as RFC 6749 asks) or JSON body; values that are not plain strings are dropped */
async function paramsOf(c: Context): Promise<Record<string, string | undefined>> {
  const isJson = c.req.header("content-type")?.includes("json");
  const raw: Record<string, unknown> = isJson ? ((await parseJsonBody(c)) ?? {}) as Record<string, unknown> : await c.req.parseBody().catch(() => ({}));
  return Object.fromEntries(Object.entries(raw).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
}

/** A client may send its id as HTTP Basic user instead of in the body (it has no secret) */
function clientIdOf(c: Context, params: Record<string, string | undefined>): string | undefined {
  const basic = /^Basic\s+(\S+)$/i.exec(c.req.header("authorization") ?? "");
  if (basic) {
    try {
      return decodeURIComponent(atob(basic[1]).split(":")[0] ?? "");
    } catch {
      throw new OAuthError("invalid_client", "The Basic credentials are malformed", 401);
    }
  }
  return params.client_id;
}

export function getAuthorizationServerMetadata(ctx: AppContext) {
  return (c: Context) => (isOAuthEnabled(ctx.config) ? c.json(authorizationServerMetadata(ctx.config)) : c.notFound());
}

export function getProtectedResourceMetadata(ctx: AppContext) {
  return (c: Context) => (isOAuthEnabled(ctx.config) ? c.json(protectedResourceMetadata(ctx.config, readSettings(ctx).instanceName)) : c.notFound());
}

export function postRegister(ctx: AppContext) {
  return oauthEndpoint(ctx, async (c) => oauthJson(c, registerClient(ctx, await parseJsonBody(c), c.get("clientIp")), 201));
}

export function getAuthorize(ctx: AppContext) {
  return (c: Context) => {
    const outcome = startAuthorization(ctx, c.req.query());
    return c.redirect(outcome.kind === "errorPage" ? oauthUrls(ctx.config).errorPage(outcome.reason) : outcome.to, 302);
  };
}

export function postToken(ctx: AppContext) {
  return oauthEndpoint(ctx, async (c) => {
    const params = await paramsOf(c);
    const clientId = clientIdOf(c, params);
    if (params.grant_type === "authorization_code") {
      return oauthJson(c, exchangeCode(ctx, { ...params, client_id: clientId }));
    }
    if (params.grant_type === "refresh_token") {
      return oauthJson(c, refreshTokens(ctx, { ...params, client_id: clientId }, c.get("clientIp")));
    }
    throw new OAuthError("unsupported_grant_type", "Use authorization_code or refresh_token");
  });
}

export function postRevoke(ctx: AppContext) {
  return oauthEndpoint(ctx, async (c) => {
    const params = await paramsOf(c);
    revokeToken(ctx, params.token, clientIdOf(c, params));
    return c.body(null, 200);
  });
}

/** Every 401 of the MCP endpoint tells the client where to log in (RFC 9728), whichever layer refused it */
export function mcpAuthChallenge(ctx: AppContext): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    await next();
    if (c.res.status === 401) {
      c.header("WWW-Authenticate", wwwAuthenticate(ctx.config, c.req.header("authorization") ? "invalid_token" : undefined));
    }
  };
}

/**
 * The consent and the cancel change what an app may do with the person's account, so they only come from the app's
 * own pages: the browser always sends `Origin` with a POST, and another site's origin is refused.
 */
export function requireSameOrigin(ctx: AppContext): MiddlewareHandler<AppEnv> {
  const origin = appOrigin(ctx.config);
  return async (c, next) => {
    if (c.req.header("origin") !== origin) {
      throw new CodedHttpException(403, "forbidden", "This request must come from the app itself");
    }
    await next();
  };
}

export function getConnectRequest(ctx: AppContext) {
  return (c: Context) => c.json(connectRequest(ctx, pathParam(c, "id")));
}

export function postConsent(ctx: AppContext) {
  return async (c: Context) => c.json(consent(ctx, pathParam(c, "id"), currentUser(c), consentInputSchema.parse(await parseJsonBody(c))));
}

export function postDeny(ctx: AppContext) {
  return (c: Context) => c.json(deny(ctx, pathParam(c, "id"), c.get("user")?.id));
}

export function getGrants(ctx: AppContext) {
  return (c: Context) => c.json({ apps: listGrants(ctx, currentUser(c).id) });
}

export function patchGrant(ctx: AppContext) {
  return async (c: Context) => c.json({ app: updateGrant(ctx, currentUser(c), pathParam(c, "id"), grantUpdateSchema.parse(await parseJsonBody(c))) });
}

export function deleteGrant(ctx: AppContext) {
  return (c: Context) => {
    disconnectGrant(ctx, currentUser(c).id, pathParam(c, "id"));
    return c.body(null, 204);
  };
}
