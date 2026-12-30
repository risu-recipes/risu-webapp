import type { RouteDoc } from "./routeDoc";
import { accountRoutes } from "./registry/account";
import { adminRoutes } from "./registry/admin";
import { adminAiRoutes, aiRoutes } from "./registry/ai";
import { adminCommunityRoutes, serverRoutes } from "./registry/communities";
import { communityRoutes } from "./registry/community";
import { kitchenRoutes } from "./registry/kitchen";
import { recipeRoutes } from "./registry/recipes";
import { adminSourceRoutes, sourceRoutes } from "./registry/sources";

/** `routeRegistry.test.ts` fails when a route is missing here */
export const routeRegistry: RouteDoc[] = [...accountRoutes, ...recipeRoutes, ...kitchenRoutes, ...communityRoutes, ...serverRoutes, ...adminRoutes, ...adminCommunityRoutes, ...sourceRoutes, ...adminSourceRoutes, ...aiRoutes, ...adminAiRoutes];

const peer = "Servers of a community talk to each other, described in docs/communities.md";

export const ignoredRoutes: Record<string, string> = {
  "GET /api/auth/*": "Better Auth (sign-in, sessions, 2FA, OIDC) answers in its own format",
  "POST /api/auth/*": "Better Auth (sign-in, sessions, 2FA, OIDC) answers in its own format",
  "GET /api/v1/live": "Server-sent events stream, described in the docs page text",
  "GET /api/docs": "The HTML page for people, built from this document",
  "POST /api/v1/mcp": "MCP endpoint, described in docs/mcp.md",
  "GET /.well-known/oauth-authorization-server": "OAuth for MCP clients (RFC 8414), described in docs/mcp.md",
  "GET /.well-known/oauth-protected-resource": "OAuth for MCP clients (RFC 9728), described in docs/mcp.md",
  "GET /.well-known/oauth-protected-resource/api/v1/mcp": "OAuth for MCP clients (RFC 9728), described in docs/mcp.md",
  "POST /oauth/register": "OAuth for MCP clients (RFC 7591), described in docs/mcp.md",
  "GET /oauth/authorize": "OAuth for MCP clients, a browser redirect, described in docs/mcp.md",
  "POST /oauth/token": "OAuth for MCP clients, described in docs/mcp.md",
  "POST /oauth/revoke": "OAuth for MCP clients (RFC 7009), described in docs/mcp.md",
  "GET /api/v1/peer": peer,
  "POST /api/v1/peer/invite": peer,
  "POST /api/v1/peer/join": peer,
  "GET /api/v1/peer/members": peer,
  "POST /api/v1/peer/members": peer,
  "POST /api/v1/peer/leave": peer,
  "POST /api/v1/peer/changed": peer,
  "POST /api/v1/peer/reports": peer,
  "GET /api/v1/peer/recipes": peer,
  "POST /api/v1/peer/recipes/entries": peer,
  "GET /api/v1/peer/recipes/:id": peer,
  "GET /api/v1/peer/recipes/:id/images/cover": peer,
  "GET /api/v1/peer/recipes/:id/images/cover-thumb": peer,
  "GET /api/v1/peer/recipes/:id/images/steps/:stepId": peer,
};
