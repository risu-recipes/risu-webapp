import type { Context } from "hono";
import type { AppContext } from "../context";
import { apiKeyInputSchema } from "@risu/shared/apiKey";
import { assertApiKeysEnabled, assertMayGiveScopes, createApiKey, listApiKeys, revokeApiKey } from "../lib/apiKeys/apiKeys";
import { currentUser } from "../lib/auth/permissions";
import { CodedHttpException } from "../lib/http/errors";
import { parseJsonBody } from "../lib/http/parseBody";
import { pathParam } from "../lib/http/pathParam";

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
    assertMayGiveScopes(user, input.scopes);
    return c.json(createApiKey(ctx.db, user.id, input), 201);
  };
}

export function deleteApiKey(ctx: AppContext) {
  return (c: Context) => {
    const id = pathParam(c, "id");
    if (!revokeApiKey(ctx.db, currentUser(c).id, id)) {
      throw new CodedHttpException(404, "not_found", "No such API key");
    }
    ctx.live.hub.closeKey(id);
    return c.body(null, 204);
  };
}
