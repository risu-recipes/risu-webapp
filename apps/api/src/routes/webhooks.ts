import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { Hono } from "hono";
import { getOneWebhook, getWebhooks, patchWebhook, postRegenerateSecret, postTestWebhook, postWebhook, removeWebhook, requireWebhooksEnabled } from "../controllers/webhooksController";
import { requireUser } from "../lib/auth/permissions";
import { limitPerUser } from "../lib/http/rateLimit";
import { rateLimits } from "../lib/http/rateLimits";

/** Session only (see lib/apiKeys/access.ts) */
export function webhookRoutes(ctx: AppContext) {
  return new Hono<AppEnv>()
    .use(requireUser)
    .use(requireWebhooksEnabled(ctx))
    .get("/", getWebhooks(ctx))
    .post("/", postWebhook(ctx))
    .get("/:id", getOneWebhook(ctx))
    .patch("/:id", patchWebhook(ctx))
    .delete("/:id", removeWebhook(ctx))
    .post("/:id/regenerate-secret", postRegenerateSecret(ctx))
    .post("/:id/test", limitPerUser(ctx, "webhook-test", rateLimits.webhookTest), postTestWebhook(ctx));
}
