import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import {
  deleteGrant,
  getAuthorizationServerMetadata,
  getAuthorize,
  getConnectRequest,
  getGrants,
  getProtectedResourceMetadata,
  patchGrant,
  postConsent,
  postDeny,
  postRegister,
  postRevoke,
  postToken,
  requireSameOrigin,
} from "../controllers/oauthController";
import { requireUser } from "../lib/auth/permissions";
import { rateLimits } from "../lib/auth/rateLimits";
import { limitRequests } from "../lib/http/rateLimit";

/** No registration or token request comes near this */
const maxOAuthBodyBytes = 64 * 1024;

/**
 * The OAuth authorization server for MCP clients (metadata, registration, authorize, token, revoke) at the root,
 * where clients look for it. Apps in a browser call these from another origin and send no cookies, so any origin may.
 */
export function oauthRoutes(ctx: AppContext) {
  const anyOrigin = cors({ origin: "*", allowMethods: ["GET", "POST", "OPTIONS"], allowHeaders: ["Content-Type", "Authorization", "MCP-Protocol-Version"] });
  const limitBody = bodyLimit({ maxSize: maxOAuthBodyBytes, onError: (c) => c.json({ error: "invalid_request", error_description: "The request body is too large" }, 413) });
  return new Hono<AppEnv>()
    .use("/.well-known/*", anyOrigin)
    .use("/oauth/register", anyOrigin, limitBody)
    .use("/oauth/token", anyOrigin, limitBody)
    .use("/oauth/revoke", anyOrigin, limitBody)
    .get("/.well-known/oauth-authorization-server", getAuthorizationServerMetadata(ctx))
    .get("/.well-known/oauth-protected-resource", getProtectedResourceMetadata(ctx))
    .get("/.well-known/oauth-protected-resource/api/v1/mcp", getProtectedResourceMetadata(ctx))
    .post("/oauth/register", limitRequests(ctx, "oauth-register", rateLimits.oauthRegister), postRegister(ctx))
    .get("/oauth/authorize", limitRequests(ctx, "oauth-authorize", rateLimits.oauthAuthorize), getAuthorize(ctx))
    .post("/oauth/token", limitRequests(ctx, "oauth-token", rateLimits.oauthToken), postToken(ctx))
    .post("/oauth/revoke", postRevoke(ctx));
}

/** What the web app's connect pages and Settings > Connect an AI call; sessions only (keys are kept out by access.ts) */
export function oauthAppRoutes(ctx: AppContext) {
  return new Hono<AppEnv>()
    .get("/requests/:id", getConnectRequest(ctx))
    .post("/requests/:id/consent", requireSameOrigin(ctx), requireUser, postConsent(ctx))
    .post("/requests/:id/deny", requireSameOrigin(ctx), postDeny(ctx))
    .get("/grants", requireUser, getGrants(ctx))
    .patch("/grants/:id", requireUser, patchGrant(ctx))
    .delete("/grants/:id", requireUser, deleteGrant(ctx));
}
