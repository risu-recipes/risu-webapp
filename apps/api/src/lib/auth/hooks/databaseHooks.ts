import type { BetterAuthOptions } from "better-auth";
import type { AuthDeps } from "./authDeps";
import { APIError, getOAuthState } from "better-auth/api";
import { readSettings } from "../../instance/settings";
import { realUserCount } from "../account/deletedUser";
import { hasAccounts } from "../account/logins";
import { newUsername } from "../account/usernameOfNewUser";
import { oidcProviderIdOf } from "../oidc/oidc";
import { admitOidcSignUp } from "../oidc/oidcAdmission";
import { syncAdminGroup } from "../oidc/oidcRoles";
import { emailVerifiedOfLogin, groupsOfLogin } from "../oidc/oidcScope";
import { claimSignUpInvite, linkInviteTo, oidcInviteToken, refuseReservedEmail } from "./signUpRules";

/** Whether the OIDC login in progress was started by a signed-in user linking a provider (`/link-social`) */
async function isOidcLinkRequest(): Promise<boolean> {
  const state = await getOAuthState<{ link?: unknown }>();
  return Boolean(state?.link);
}

/** Runs when Better Auth writes accounts, logins and sessions, whichever route or provider it was */
export function databaseHooks(deps: AuthDeps) {
  const { config, db, log, hooks } = deps;
  const oidcProviders = new Map(config.auth.oidc.map((provider) => [provider.id, provider]));
  return {
    user: {
      create: {
        before: async (user, context) => {
          refuseReservedEmail(user.email);
          const username = newUsername(db, user);
          // A provider that sends no name claim would leave the person nameless wherever others see them
          user = { ...user, username, name: user.name?.trim() ? user.name : username };
          const providerId = oidcProviderIdOf(context);
          if (realUserCount(db) === 0) {
            // The first OIDC login sets the instance up, but only when there is no password setup page to do it
            if (providerId && config.auth.password_login) {
              throw new APIError("FORBIDDEN", { message: "Set up the instance first", code: "SETUP_REQUIRED" });
            }
            // Safety net: whatever way the first user comes in, they are the admin
            return { data: { ...user, role: "admin" } };
          }
          if (providerId) {
            const provider = oidcProviders.get(providerId);
            if (!provider) {
              throw new APIError("FORBIDDEN", { message: "Unknown login provider", code: "UNKNOWN_PROVIDER" });
            }
            admitOidcSignUp(db, { provider, registration: readSettings({ db, config }).registration, email: user.email, inviteToken: await oidcInviteToken() });
            return { data: user };
          }
          claimSignUpInvite(deps, user.email, context);
          return { data: user };
        },
        after: async (created, context) => {
          await linkInviteTo(created.id, deps, context);
        },
      },
      update: {
        // Also covers the confirmation link of an email change, which applies the address without the route hook
        before: async (data) => {
          refuseReservedEmail(data.email);
        },
      },
    },
    account: {
      create: {
        before: async (account, context) => {
          const provider = oidcProviders.get(oidcProviderIdOf(context) ?? "");
          // Linking by email alone needs a provider that checks addresses, and that says it checked this one
          // (Better Auth skips its own email_verified check for trusted providers)
          const trusted = provider?.trust_email && emailVerifiedOfLogin();
          if (provider && !trusted && !(await isOidcLinkRequest()) && hasAccounts(db, account.userId)) {
            throw new APIError("FORBIDDEN", { message: "An account with this email exists already", code: "account_not_linked" });
          }
        },
      },
    },
    session: {
      create: {
        // Every OIDC login: the role follows the provider's groups when `admin_group` is set
        before: async (session, context) => {
          const provider = oidcProviders.get(oidcProviderIdOf(context) ?? "");
          if (provider?.admin_group) {
            syncAdminGroup(db, log, session.userId, provider.admin_group, groupsOfLogin());
          }
        },
      },
      delete: {
        after: async (session) => {
          hooks.sessionEnded?.(session);
        },
      },
    },
  } satisfies BetterAuthOptions["databaseHooks"];
}
