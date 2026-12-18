import type { Context } from "hono";
import type { AppContext } from "../context";
import { apiKeyInputSchema, isAdminScope } from "@risu/shared/apiKey";
import { HTTPException } from "hono/http-exception";
import { assertApiKeysEnabled, createApiKey, listApiKeys, revokeApiKey } from "../lib/apiKeys/apiKeys";
import { currentUser, isAdmin } from "../lib/auth/permissions";
import { CodedHttpException } from "../lib/http/errors";
import { parseJsonBody } from "../lib/http/parseBody";

export function requireApiKeysEnabled(ctx: AppContext) {
  return async (_c: Context, next: () => Promise<void>) => {
    assertApiKeysEnabled(ctx);
    await next();
  };
}

export function getApiKeys(ctx: AppContext) {
  return (c: Context) => c.json({ keys: listApiKeys(ctx.db, currentUser(c).id) });
}

export function postApiKey(ctx: AppContext) {
  return async (c: Context) => {
    const input = apiKeyInputSchema.parse(await parseJsonBody(c));
    const user = currentUser(c);
    if (!isAdmin(user) && input.scopes.some(isAdminScope)) {
      throw new CodedHttpException(403, "forbidden", "Only admins can create keys with admin scopes");
    }
    return c.json(createApiKey(ctx.db, user.id, input), 201);
  };
}

export function deleteApiKey(ctx: AppContext) {
  return (c: Context) => {
    const id = c.req.param("id") ?? "";
    if (!revokeApiKey(ctx.db, currentUser(c).id, id)) {
      throw new HTTPException(404, { message: "No such API key" });
    }
    ctx.live.hub.closeKey(id);
    return c.body(null, 204);
  };
}
