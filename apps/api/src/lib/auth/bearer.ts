import type { AppContext } from "../../context";
import type { KeyAuth } from "../apiKeys/apiKeys";
import { authenticateKey } from "../apiKeys/apiKeys";
import { isOAuthEnabled } from "../oauth/metadata";
import { authenticateAccessToken, looksLikeAccessToken } from "../oauth/tokens";

/** The one resource OAuth tokens are issued for (RFC 8707 / the MCP spec: a token works only where it was meant to) */
export const isOAuthResourcePath = (path: string) => path === "/api/v1/mcp" || path.startsWith("/api/v1/mcp/");

/**
 * The user and scopes behind a bearer secret: an API key anywhere, or the access token of a connected AI at the MCP
 * endpoint. Both come out the same, so the MCP tools check them alike. Tokens stop working while connecting AIs is off.
 * API keys are looked up first: the prefix only tells which other table to try, since an older key may start like a token.
 */
export function authenticateBearer(ctx: Pick<AppContext, "db" | "config">, secret: string, path: string): KeyAuth | null {
  const key = authenticateKey(ctx.db, secret);
  if (key || !looksLikeAccessToken(secret)) {
    return key;
  }
  return isOAuthEnabled(ctx.config) && isOAuthResourcePath(path) ? authenticateAccessToken(ctx.db, secret) : null;
}
