import type { PublicInstance } from "@risu/shared/instance";
import type { Context } from "hono";
import type { AppContext } from "../context";
import { needsSetup } from "../lib/auth/setup";
import { readSettings } from "../lib/instance/settings";
import { oauthUrls } from "../lib/oauth/metadata";
import { appVersion } from "../lib/version";

export function getInstance(ctx: AppContext) {
  return (c: Context) => {
    const instance: PublicInstance = {
      ...readSettings(ctx),
      needsSetup: needsSetup(ctx.db),
      passwordLogin: ctx.config.auth.password_login,
      emailEnabled: ctx.mailer.enabled,
      apiEnabled: ctx.config.api.enabled,
      mcpEnabled: ctx.config.mcp.enabled,
      webhooksEnabled: ctx.config.webhooks.enabled,
      publicUrl: oauthUrls(ctx.config).issuer,
      oidcProviders: ctx.config.auth.oidc.map(({ id, name, icon }) => ({ id, name, icon })),
      version: appVersion,
    };
    return c.json(instance);
  };
}
