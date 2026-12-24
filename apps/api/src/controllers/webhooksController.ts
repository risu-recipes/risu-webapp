import type { Context } from "hono";
import type { AppContext } from "../context";
import { webhookInputSchema, webhookPatchSchema } from "@risu/shared/webhook";
import { currentUser } from "../lib/auth/permissions";
import { parseJsonBody } from "../lib/http/parseBody";
import { pathParam } from "../lib/http/pathParam";
import { assertEnabled, createWebhook, deleteWebhook, getWebhook, listWebhooks, regenerateSecret, updateWebhook } from "../lib/webhooks/webhooks";

export function getWebhooks(ctx: AppContext) {
  return (c: Context) => c.json({ webhooks: listWebhooks(ctx, currentUser(c).id) });
}

export function getOneWebhook(ctx: AppContext) {
  return (c: Context) => c.json(getWebhook(ctx, currentUser(c).id, pathParam(c, "id")));
}

export function postWebhook(ctx: AppContext) {
  return async (c: Context) => c.json(createWebhook(ctx, currentUser(c).id, webhookInputSchema.parse(await parseJsonBody(c))), 201);
}

export function patchWebhook(ctx: AppContext) {
  return async (c: Context) => c.json({ webhook: updateWebhook(ctx, currentUser(c).id, pathParam(c, "id"), webhookPatchSchema.parse(await parseJsonBody(c))) });
}

export function postRegenerateSecret(ctx: AppContext) {
  return (c: Context) => c.json(regenerateSecret(ctx, currentUser(c).id, pathParam(c, "id")));
}

export function postTestWebhook(ctx: AppContext) {
  return async (c: Context) => c.json({ delivery: await ctx.webhooks.sendTest(currentUser(c).id, pathParam(c, "id")) });
}

export function removeWebhook(ctx: AppContext) {
  return (c: Context) => {
    deleteWebhook(ctx, currentUser(c).id, pathParam(c, "id"));
    return c.body(null, 204);
  };
}

/** Webhooks switched off in the config answer 404 everywhere */
export function requireWebhooksEnabled(ctx: AppContext) {
  return async (_c: Context, next: () => Promise<void>) => {
    assertEnabled(ctx);
    await next();
  };
}
