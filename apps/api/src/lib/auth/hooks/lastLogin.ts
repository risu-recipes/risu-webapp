import type { HookContext } from "../types";
import type { AuthDeps } from "./authDeps";
import { APIError, getSessionFromCtx } from "better-auth/api";

/** Keep one usable way in: password login may be off and providers removed */
export async function refuseUnlinkingLastUsable({ config }: Pick<AuthDeps, "config">, ctx: HookContext): Promise<void> {
  const current = await getSessionFromCtx(ctx);
  const accountId: unknown = ctx.body?.accountId;
  if (!current || typeof accountId !== "string") {
    return;
  }
  const accounts = await ctx.context.internalAdapter.findAccounts(current.user.id);
  const isUsable = (account: (typeof accounts)[number]) => (account.providerId === "credential" ? config.auth.password_login && Boolean(account.password) : config.auth.oidc.some((provider) => provider.id === account.providerId));
  if (accounts.some((account) => account.id === accountId) && !accounts.some((account) => account.id !== accountId && isUsable(account))) {
    throw new APIError("BAD_REQUEST", { message: "This is the only way left to log in", code: "LAST_LOGIN_METHOD" });
  }
}
