import type { RouteDoc } from "./routeDoc";
import { accountRoutes } from "./registry/account";
import { adminRoutes } from "./registry/admin";
import { communityRoutes } from "./registry/community";
import { kitchenRoutes } from "./registry/kitchen";
import { recipeRoutes } from "./registry/recipes";

/** Every public route of the API; `routeRegistry.test.ts` fails when a route of the app is missing here */
export const routeRegistry: RouteDoc[] = [...accountRoutes, ...recipeRoutes, ...kitchenRoutes, ...communityRoutes, ...adminRoutes];

/** Routes the registry leaves out on purpose, with the reason */
export const ignoredRoutes: Record<string, string> = {
  "GET /api/auth/*": "Better Auth (sign-in, sessions, 2FA, OIDC) answers in its own format",
  "POST /api/auth/*": "Better Auth (sign-in, sessions, 2FA, OIDC) answers in its own format",
  "GET /api/v1/live": "Server-sent events stream, described in the docs page text",
  "GET /api/docs": "The HTML page for people, built from this document",
  "POST /api/v1/mcp": "MCP endpoint, described in docs/mcp.md",
};
