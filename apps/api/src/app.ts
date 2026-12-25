import type { AppContext } from "./context";
import type { AppEnv } from "./lib/auth/types";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { Hono } from "hono";
import { csrf } from "hono/csrf";
import { mcpAuthChallenge } from "./controllers/oauthController";
import { apiKeyAccess } from "./lib/apiKeys/access";
import { authHandler } from "./lib/auth/authHandler";
import { loadSession } from "./lib/auth/sessionMiddleware";
import { appOrigin } from "./lib/config/appUrl";
import { resolveClient } from "./lib/http/clientIpMiddleware";
import { compressJsonAnswers } from "./lib/http/compression";
import { createErrorHandler, notFoundHandler } from "./lib/http/errors";
import { jsonBodyLimit, limitJsonBodies, limitOtherBodies, maxAuthBodyBytes, maxJsonBodyBytes } from "./lib/http/jsonBodyLimit";
import { strictTransportSecurity } from "./lib/http/strictTransportSecurity";
import { logRequests } from "./lib/logging/httpLog";
import { serveWeb } from "./lib/web/serveWeb";
import { adminRoutes } from "./routes/admin";
import { apiKeyRoutes } from "./routes/apiKeys";
import { calendarRoutes } from "./routes/calendar";
import { categoryRoutes } from "./routes/categories";
import { collectionRoutes } from "./routes/collections";
import { communityRoutes } from "./routes/communities";
import { cookRoutes, staplesRoutes } from "./routes/cook";
import { cookingHistoryRoutes } from "./routes/cookingHistory";
import { discoverRoutes } from "./routes/discover";
import { foodRoutes } from "./routes/foods";
import { healthRoutes } from "./routes/health";
import { householdRoutes } from "./routes/household";
import { imageRoutes } from "./routes/images";
import { instanceRoutes } from "./routes/instance";
import { inviteRoutes } from "./routes/invites";
import { labelRoutes } from "./routes/labels";
import { libraryRoutes } from "./routes/library";
import { liveRoutes } from "./routes/live";
import { mcpRoutes } from "./routes/mcp";
import { meRoutes } from "./routes/me";
import { mealPlanRoutes } from "./routes/mealPlan";
import { notificationRoutes } from "./routes/notifications";
import { oauthAppRoutes, oauthRoutes } from "./routes/oauth";
import { openApiRoutes } from "./routes/openapi";
import { peerRoutes } from "./routes/peer";
import { recipeRoutes } from "./routes/recipes";
import { reportRoutes } from "./routes/reports";
import { savedRoutes } from "./routes/saved";
import { setupRoutes } from "./routes/setup";
import { sharedRoutes } from "./routes/shared";
import { shoppingListRoutes } from "./routes/shoppingList";
import { userRoutes } from "./routes/users";
import { webhookRoutes } from "./routes/webhooks";

/** Only the upload of an import file may be larger than an image upload */
const importUploadPath = "/api/v1/me/imports";

const megabytes = (value: number) => Math.ceil(value * 1024 * 1024);

/** What the server accepts at all (Bun's `maxRequestBodySize`): the larger of an image upload and an import file */
export function maxBodyBytes(config: AppContext["config"]): number {
  return megabytes(Math.max(config.storage.max_upload_mb, config.storage.max_import_mb) + 1);
}

export function createApp(ctx: AppContext): Hono<AppEnv> {
  const { web_dir } = ctx.config.server;
  if (web_dir && !existsSync(join(web_dir, "index.html"))) {
    throw new Error(`server.web_dir (RISU_SERVER_WEB_DIR): no index.html in ${web_dir}`);
  }
  const app = new Hono<AppEnv>();
  // Better Auth answers in its own format; everything else of ours uses the shared error shape
  app.use("*", strictTransportSecurity(ctx.config.server.public_url));
  app.use("*", resolveClient(ctx.config.server.trusted_proxies, ctx.log));
  if (ctx.log.isEnabled("debug")) {
    app.use("*", logRequests(ctx.log));
  }
  // The admin plugin's own HTTP routes (set-role, remove-user, impersonate-user, ...) would skip every rule in
  // lib/admin; we only call them in-process through ctx.auth.api
  app.all("/api/auth/admin/*", (c) => c.notFound());
  // The server takes bodies as large as an import file; everywhere else the image upload stays the most
  app.use("*", limitOtherBodies(megabytes(ctx.config.storage.max_upload_mb + 1), [importUploadPath], ctx.config.storage.max_upload_mb));
  app.use("/api/auth/*", jsonBodyLimit(maxAuthBodyBytes));
  app.on(["GET", "POST"], "/api/auth/*", authHandler(ctx));
  app.route("/", oauthRoutes(ctx));
  app.use("/api/v1/*", compressJsonAnswers);
  // Form-like bodies (urlencoded, multipart, text/plain) need no CORS preflight, so a page on a sibling
  // subdomain could post them with the session cookie; only the instance's own origin may send them
  app.use("/api/v1/*", csrf({ origin: appOrigin(ctx.config) }));
  // MCP reads its body with the same limit itself, so a client gets a JSON-RPC error (controllers/mcpController.ts)
  app.use("/api/v1/*", limitJsonBodies(maxJsonBodyBytes, ["/api/v1/mcp"], [importUploadPath]));
  app.use("/api/v1/mcp", mcpAuthChallenge(ctx));
  app.use("/api/v1/*", loadSession(ctx));
  app.use("/api/v1/*", apiKeyAccess);
  app.route("/api/v1/health", healthRoutes(ctx));
  app.route("/api/v1/live", liveRoutes(ctx));
  app.route("/api/v1/setup", setupRoutes(ctx));
  app.route("/api/v1/me", meRoutes(ctx));
  app.route("/api/v1/instance", instanceRoutes(ctx));
  app.route("/api/v1/invites", inviteRoutes(ctx));
  app.route("/api/v1/admin", adminRoutes(ctx));
  app.route("/api/v1/api-keys", apiKeyRoutes(ctx));
  app.route("/api/v1/images", imageRoutes(ctx));
  app.route("/api/v1/discover", discoverRoutes(ctx));
  if (ctx.config.communities.enabled) {
    app.route("/api/v1/communities", communityRoutes(ctx));
    app.route("/api/v1/peer", peerRoutes(ctx));
  }
  app.route("/api/v1/library", libraryRoutes(ctx));
  app.route("/api/v1/recipes", recipeRoutes(ctx));
  app.route("/api/v1/cooked", cookingHistoryRoutes(ctx));
  app.route("/api/v1/cook", cookRoutes(ctx));
  app.route("/api/v1/shared", sharedRoutes(ctx));
  app.route("/api/v1/notifications", notificationRoutes(ctx));
  app.route("/api/v1/reports", reportRoutes(ctx));
  app.route("/api/v1/saved", savedRoutes(ctx));
  app.route("/api/v1/collections", collectionRoutes(ctx));
  app.route("/api/v1/categories", categoryRoutes(ctx));
  app.route("/api/v1/labels", labelRoutes(ctx));
  app.route("/api/v1/foods", foodRoutes(ctx));
  app.route("/api/v1/shopping-list", shoppingListRoutes(ctx));
  app.route("/api/v1/staples", staplesRoutes(ctx));
  app.route("/api/v1/calendar", calendarRoutes(ctx));
  app.route("/api/v1/meal-plan", mealPlanRoutes(ctx));
  app.route("/api/v1/household", householdRoutes(ctx));
  app.route("/api/v1/users", userRoutes(ctx));
  app.route("/api/v1/webhooks", webhookRoutes(ctx));
  app.route("/api/v1/oauth", oauthAppRoutes(ctx));
  if (ctx.config.mcp.enabled) {
    app.route("/api/v1/mcp", mcpRoutes(ctx));
  }
  if (ctx.config.api.docs_enabled) {
    app.route("/", openApiRoutes(ctx));
  }

  if (web_dir) {
    app.on(["GET", "HEAD"], "*", serveWeb(web_dir));
  }

  app.notFound(notFoundHandler);
  app.onError(createErrorHandler(ctx.log));
  return app;
}
