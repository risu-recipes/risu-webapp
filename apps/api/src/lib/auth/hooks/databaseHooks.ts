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

async function isOidcLinkRequest(): Promise<boolean> {
  const state = await getOAuthState<{ link?: unknown }>();
  return Boolean(state?.link);
}

export function databaseHooks(deps: AuthDeps) {
  const { config, db, log, hooks } = deps;
  const oidcProviders = new Map(config.auth.oidc.map((provider) => [provider.id, provider]));
  return {
    user: {
      create: {
        before: async (user, context) => {
          refuseReservedEmail(user.email);
          const username = newUsername(db, user);
          // Without a name claim the person would show as nameless
          user = { ...user, username, name: user.name?.trim() ? user.name : username };
          const providerId = oidcProviderIdOf(context);
          if (realUserCount(db) === 0) {
            // First OIDC login sets up only if there is no password setup page
            if (providerId && config.auth.password_login) {
              throw new APIError("FORBIDDEN", { message: "Set up the instance first", code: "SETUP_REQUIRED" });
            }
            // Safety net: the first user is always admin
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
        // Also covers email-change confirmation links, which skip the route hook
        before: async (data) => {
          refuseReservedEmail(data.email);
        },
      },
    },
    account: {
      create: {
        before: async (account, context) => {
          const provider = oidcProviders.get(oidcProviderIdOf(context) ?? "");
          // Linking by email needs `trust_email` and email_verified (Better Auth skips that check for trusted
          // providers)
          const trusted = provider?.trust_email && emailVerifiedOfLogin();
          if (provider && !trusted && !(await isOidcLinkRequest()) && hasAccounts(db, account.userId)) {
            throw new APIError("FORBIDDEN", { message: "An account with this email exists already", code: "account_not_linked" });
          }
        },
      },
    },
    session: {
      create: {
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
