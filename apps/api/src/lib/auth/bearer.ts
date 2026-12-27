import type { DbConfigCtx } from "../../context";
import type { KeyAuth } from "../apiKeys/apiKeys";
import { authenticateKey } from "../apiKeys/apiKeys";
import { isOAuthEnabled } from "../oauth/metadata";
import { authenticateAccessToken, looksLikeAccessToken } from "../oauth/tokens";

/** Tokens work only for this resource (RFC 8707, MCP spec) */
export const isOAuthResourcePath = (path: string) => path === "/api/v1/mcp" || path.startsWith("/api/v1/mcp/");

/**
 * API keys work anywhere, OAuth tokens only at MCP. Keys are looked up first: an older key may start like a
 * token
 */
export function authenticateBearer(ctx: DbConfigCtx, secret: string, path: string): KeyAuth | null {
  const key = authenticateKey(ctx.db, secret);
  if (key || !looksLikeAccessToken(secret)) {
    return key;
  }
  return isOAuthEnabled(ctx.config) && isOAuthResourcePath(path) ? authenticateAccessToken(ctx.db, secret) : null;
}
