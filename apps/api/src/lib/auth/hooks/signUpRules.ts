import type { HookContext } from "../types";
import type { AuthDeps } from "./authDeps";
import { inviteHeader } from "@risu/shared/admin";
import { addOAuthServerContext, APIError, getOAuthState } from "better-auth/api";
import { readSettings } from "../../instance/settings";
import { claimInvite, findInviteByToken, findOpenInvite, setInviteUser } from "../../invites/invites";
import { isReservedEmail, realUserCount } from "../account/deletedUser";
import { oidcProviderIdOf } from "../oidc/oidc";
import { inSetupScope } from "../setup/setupScope";

/** The request a database hook runs in; null outside of one */
export type DbHookContext = Pick<HookContext, "path" | "headers" | "request" | "params"> | null;

export const signUpPath = "/sign-up/email";

export function refuseReservedEmail(email: unknown): void {
  if (typeof email === "string" && isReservedEmail(email)) {
    throw new APIError("BAD_REQUEST", { message: "This email address cannot be used", code: "EMAIL_RESERVED" });
  }
}

/** The invite the web app sends along with a sign-up or the start of a provider login */
function inviteTokenOf(ctx: Pick<HookContext, "headers" | "request">): string | undefined {
  return (ctx.headers ?? ctx.request?.headers)?.get(inviteHeader)?.trim() || undefined;
}

/** Before `/sign-in/social`: an OIDC login is a browser round trip, so the invite is carried in the flow state (set here, not by the client) */
export async function carryInviteThroughOidc(ctx: HookContext): Promise<void> {
  const token = inviteTokenOf(ctx);
  if (token) {
    await addOAuthServerContext({ inviteToken: token });
  }
}

/** The invite token of the request that started the OIDC login in progress (see `carryInviteThroughOidc`) */
export async function oidcInviteToken(): Promise<string | undefined> {
  const state = await getOAuthState<{ serverContext?: { inviteToken?: unknown } }>();
  const token = state?.serverContext?.inviteToken;
  return typeof token === "string" ? token : undefined;
}

/** Before the sign-up form: the first account is created by the setup flow only, and then the registration mode decides */
export function refuseUninvitedSignUp({ config, db }: Pick<AuthDeps, "config" | "db">, ctx: HookContext): void {
  if (inSetupScope()) {
    return;
  }
  if (realUserCount(db) === 0) {
    throw new APIError("FORBIDDEN", { message: "Set up the instance first" });
  }
  const { registration } = readSettings({ db, config });
  if (registration === "closed") {
    throw new APIError("FORBIDDEN", { message: "Registration is closed" });
  }
  if (registration === "invite") {
    const token = inviteTokenOf(ctx);
    const invite = token ? findOpenInvite(db, token) : null;
    if (!invite) {
      throw new APIError("FORBIDDEN", { message: "You need a valid invite to sign up" });
    }
    const email = typeof ctx.body?.email === "string" ? ctx.body.email.toLowerCase() : "";
    if (invite.email && invite.email !== email) {
      throw new APIError("FORBIDDEN", { message: "This invite is for a different email address" });
    }
  }
}

/** While the account of the sign-up form is made: uses the invite up. A provider login does this in `admitOidcSignUp` */
export function claimSignUpInvite({ config, db }: Pick<AuthDeps, "config" | "db">, email: string, context: DbHookContext): void {
  if (context?.path !== signUpPath || inSetupScope()) {
    return;
  }
  const { registration } = readSettings({ db, config });
  const token = inviteTokenOf(context);
  const invite = token ? findInviteByToken(db, token) : null;
  // In invite mode the before hook checked the address already. While registration is open an invite is not needed, but one
  // that is meant for this address is still claimed, so the admin sees it used and hears who joined.
  const meantForUser = registration === "invite" || !invite?.email || invite.email === email.toLowerCase();
  // Claiming is a single UPDATE, so a token can only be used once even when sign-ups race
  const claimed = invite && meantForUser && claimInvite(db, invite.id);
  if (registration === "invite" && !claimed) {
    throw new APIError("FORBIDDEN", { message: "You need a valid invite to sign up", code: "INVITE_REQUIRED" });
  }
}

/** Once the account exists, by form or provider: the invite it used up remembers who came with it */
export async function linkInviteTo(userId: string, { db, hooks }: Pick<AuthDeps, "db" | "hooks">, context: DbHookContext): Promise<void> {
  const token = context?.path === signUpPath ? inviteTokenOf(context) : oidcProviderIdOf(context) ? await oidcInviteToken() : undefined;
  const invite = token ? findInviteByToken(db, token) : null;
  if (invite?.usedAt && !invite.usedBy) {
    setInviteUser(db, invite.id, userId);
    hooks.inviteAccepted?.(invite.id, userId);
  }
}
