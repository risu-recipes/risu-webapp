import type { AppContext } from "./context";
import type { AppEnv } from "./lib/auth/types";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { aiImportLimits } from "@risu/shared/ai";
import { Hono } from "hono";
import { csrf } from "hono/csrf";
import { mcpAuthChallenge } from "./controllers/oauthController";
import { apiKeyAccess } from "./lib/apiKeys/access";
import { authHandler } from "./lib/auth/authHandler";
import { loadSession } from "./lib/auth/sessionMiddleware";
import { appOrigin } from "./lib/config/appUrl";
import { refuseDemoWrites } from "./lib/demo/demoGuard";
import { resolveClient } from "./lib/http/clientIpMiddleware";
import { compressJsonAnswers } from "./lib/http/compression";
import { createErrorHandler, notFoundHandler } from "./lib/http/errors";
import { jsonBodyLimit, limitJsonBodies, limitOtherBodies, maxAuthBodyBytes, maxJsonBodyBytes } from "./lib/http/jsonBodyLimit";
import { strictTransportSecurity } from "./lib/http/strictTransportSecurity";
import { logRequests } from "./lib/logging/httpLog";
import { serveWeb } from "./lib/web/serveWeb";
import { adminRoutes } from "./routes/admin";
import { aiRoutes } from "./routes/ai";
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
import { sourceRoutes } from "./routes/sources";
import { userRoutes } from "./routes/users";
import { webhookRoutes } from "./routes/webhooks";

/** These limit themselves: they may exceed the image upload size */
const importUploadPath = "/api/v1/me/imports";
const aiPaths = ["/api/v1/ai/import", "/api/v1/ai/chat"];

const megabytes = (value: number) => Math.ceil(value * 1024 * 1024);

/** Bun's `maxRequestBodySize`: the largest of image upload, import file and photos for AI */
export function maxBodyBytes(config: AppContext["config"]): number {
  return megabytes(Math.max(config.storage.max_upload_mb, config.storage.max_import_mb, aiImportLimits.totalMb) + 1);
}

export function createApp(ctx: AppContext): Hono<AppEnv> {
  const { web_dir } = ctx.config.server;
  if (web_dir && !existsSync(join(web_dir, "index.html"))) {
    throw new Error(`server.web_dir (RISU_SERVER_WEB_DIR): no index.html in ${web_dir}`);
  }
  const app = new Hono<AppEnv>();
  app.use("*", strictTransportSecurity(ctx.config.server.public_url));
  app.use("*", resolveClient(ctx.config.server.trusted_proxies, ctx.log));
  if (ctx.config.demo.enabled) {
    app.use("*", refuseDemoWrites());
  }
  if (ctx.log.isEnabled("debug")) {
    app.use("*", logRequests(ctx.log));
  }
  // The admin plugin's HTTP routes would skip the rules in lib/admin; only call them via ctx.auth.api
  app.all("/api/auth/admin/*", (c) => c.notFound());
  app.use("*", limitOtherBodies(megabytes(ctx.config.storage.max_upload_mb + 1), [importUploadPath, ...aiPaths], ctx.config.storage.max_upload_mb));
  app.use("/api/auth/*", jsonBodyLimit(maxAuthBodyBytes));
  app.on(["GET", "POST"], "/api/auth/*", authHandler(ctx));
  app.route("/", oauthRoutes(ctx));
  app.use("/api/v1/*", compressJsonAnswers);
  // Form-like bodies need no CORS preflight: a sibling subdomain could post them with the session cookie
  app.use("/api/v1/*", csrf({ origin: appOrigin(ctx.config) }));
  // MCP applies the same limit itself, to answer with a JSON-RPC error
  app.use("/api/v1/*", limitJsonBodies(maxJsonBodyBytes, ["/api/v1/mcp"], [importUploadPath]));
  app.use("/api/v1/mcp", mcpAuthChallenge(ctx));
  app.use("/api/v1/*", loadSession(ctx));
  app.use("/api/v1/*", apiKeyAccess);
  app.route("/api/v1/health", healthRoutes(ctx));
  // Nothing changes in a demo, and its one account would soon reach the limit of connections
  if (!ctx.config.demo.enabled) {
    app.route("/api/v1/live", liveRoutes(ctx));
  }
  app.route("/api/v1/setup", setupRoutes(ctx));
  app.route("/api/v1/me", meRoutes(ctx));
  app.route("/api/v1/instance", instanceRoutes(ctx));
  app.route("/api/v1/invites", inviteRoutes(ctx));
  // Reading is enough to download backups and logs, should a demo's public login ever belong to an admin
  if (!ctx.config.demo.enabled) {
    app.route("/api/v1/admin", adminRoutes(ctx));
  }
  app.route("/api/v1/api-keys", apiKeyRoutes(ctx));
  app.route("/api/v1/images", imageRoutes(ctx));
  app.route("/api/v1/discover", discoverRoutes(ctx));
  if (ctx.config.communities.enabled) {
    app.route("/api/v1/communities", communityRoutes(ctx));
    app.route("/api/v1/peer", peerRoutes(ctx));
  }
  app.route("/api/v1/sources", sourceRoutes(ctx));
  app.route("/api/v1/library", libraryRoutes(ctx));
  app.route("/api/v1/recipes", recipeRoutes(ctx));
  app.route("/api/v1/ai", aiRoutes(ctx));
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
  // Better Auth answers in its own error format; all other routes use the shared one
  app.onError(createErrorHandler(ctx.log));
  return app;
}
