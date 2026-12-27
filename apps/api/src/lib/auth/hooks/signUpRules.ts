import type { HookContext } from "../types";
import type { AuthDeps } from "./authDeps";
import { inviteHeader } from "@risu/shared/admin";
import { addOAuthServerContext, APIError, getOAuthState } from "better-auth/api";
import { readSettings } from "../../instance/settings";
import { claimInvite, findInviteByToken, findOpenInvite, setInviteUser } from "../../invites/invites";
import { isReservedEmail, realUserCount } from "../account/deletedUser";
import { oidcProviderIdOf } from "../oidc/oidc";
import { inSetupScope } from "../setup/setupScope";

/** null outside a request */
export type DbHookContext = Pick<HookContext, "path" | "headers" | "request" | "params"> | null;

export const signUpPath = "/sign-up/email";

export function refuseReservedEmail(email: unknown): void {
  if (typeof email === "string" && isReservedEmail(email)) {
    throw new APIError("BAD_REQUEST", { message: "This email address cannot be used", code: "EMAIL_RESERVED" });
  }
}

function inviteTokenOf(ctx: Pick<HookContext, "headers" | "request">): string | undefined {
  return (ctx.headers ?? ctx.request?.headers)?.get(inviteHeader)?.trim() || undefined;
}

/** OIDC is a browser round trip: the invite travels in flow state set by the server */
export async function carryInviteThroughOidc(ctx: HookContext): Promise<void> {
  const token = inviteTokenOf(ctx);
  if (token) {
    await addOAuthServerContext({ inviteToken: token });
  }
}

export async function oidcInviteToken(): Promise<string | undefined> {
  const state = await getOAuthState<{ serverContext?: { inviteToken?: unknown } }>();
  const token = state?.serverContext?.inviteToken;
  return typeof token === "string" ? token : undefined;
}

/** The first account only via setup; then the registration mode decides */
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

/** Sign-up form only; provider logins use `admitOidcSignUp` */
export function claimSignUpInvite({ config, db }: Pick<AuthDeps, "config" | "db">, email: string, context: DbHookContext): void {
  if (context?.path !== signUpPath || inSetupScope()) {
    return;
  }
  const { registration } = readSettings({ db, config });
  const token = inviteTokenOf(context);
  const invite = token ? findInviteByToken(db, token) : null;
  // With open registration, an invite for this address is still claimed so the admin sees it used
  const meantForUser = registration === "invite" || !invite?.email || invite.email === email.toLowerCase();
  // A single UPDATE, so racing sign-ups cannot reuse a token
  const claimed = invite && meantForUser && claimInvite(db, invite.id);
  if (registration === "invite" && !claimed) {
    throw new APIError("FORBIDDEN", { message: "You need a valid invite to sign up", code: "INVITE_REQUIRED" });
  }
}

export async function linkInviteTo(userId: string, { db, hooks }: Pick<AuthDeps, "db" | "hooks">, context: DbHookContext): Promise<void> {
  const token = context?.path === signUpPath ? inviteTokenOf(context) : oidcProviderIdOf(context) ? await oidcInviteToken() : undefined;
  const invite = token ? findInviteByToken(db, token) : null;
  if (invite?.usedAt && !invite.usedBy) {
    setInviteUser(db, invite.id, userId);
    hooks.inviteAccepted?.(invite.id, userId);
  }
}
