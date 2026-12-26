import type { AuthDeps } from "./hooks/authDeps";
import { branding } from "@risu/shared/branding";
import { maxPasswordLength, minPasswordLength } from "@risu/shared/user";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { admin, genericOAuth, twoFactor } from "better-auth/plugins";
import * as schema from "../../db/schema";
import { appOrigin, appUrl } from "../config/appUrl";
import { resetLinkMinutes, sendConfirmEmailChangeMail, sendQuietly, sendResetPasswordMail, sendVerifyEmailMail } from "../email/mails";
import { clientIpHeader } from "../http/clientIpHeader";
import { betterAuthRateLimit } from "../http/rateLimits";
import { readSettings } from "../instance/settings";
import { hasPassword } from "./account/logins";
import { databaseHooks } from "./hooks/databaseHooks";
import { afterRequest, beforeRequest } from "./hooks/requestHooks";
import { genericOAuthConfigs } from "./oidc/oidc";
import { clearPasswordFailures } from "./password/passwordLockout";
import { offerResetLink } from "./password/resetLinks";

export type Auth = ReturnType<typeof createAuth>;

const secondsPerDay = 24 * 60 * 60;

// Wrong codes: 5 in a row lock the second step for the account (Better Auth also ends a sign-in attempt after 5 wrong codes)
const twoFactorLockout = { enabled: true, maxFailedAttempts: 5, durationSeconds: 15 * 60 };

const sessionUpdateSeconds = 60 * 60;

/** Better Auth wired to our database and config */
export function createAuth(deps: AuthDeps) {
  const { config, db, mailer, log, hooks } = deps;
  const { public_url } = config.server;
  const mailEnv = { db, config, mailer };

  return betterAuth({
    secret: config.auth.secret,
    baseURL: public_url,
    basePath: "/api/auth",
    appName: branding.name,
    trustedOrigins: [appOrigin(config)],
    database: drizzleAdapter(db, { provider: "sqlite", schema }),
    emailAndPassword: {
      enabled: config.auth.password_login,
      ...(hooks.passwordHasher ? { password: hooks.passwordHasher } : {}),
      minPasswordLength,
      maxPasswordLength,
      resetPasswordTokenExpiresIn: resetLinkMinutes * 60,
      revokeSessionsOnPasswordReset: true,
      // The new password must work right away, also after a lockout (the reset is the way out of one), and AI apps
      // connected with the old password are disconnected
      onPasswordReset: async ({ user }) => {
        clearPasswordFailures(db, user.email);
        hooks.passwordChanged?.(user.id);
      },
      // An admin who asked for the link gets it (lib/admin/users.ts mails it or shows it); a person who asked for it
      // themselves ("forgot password") gets it by mail, or nothing visible when SMTP is off. An account without a
      // password (OIDC only) gets nothing that way: it adds one from the account page, so the mailbox alone
      // cannot get around the provider.
      sendResetPassword: async ({ user, token }) => {
        const url = appUrl(config, `/reset-password/${token}`);
        const offered = offerResetLink({ url, expiresAt: new Date(Date.now() + resetLinkMinutes * 60 * 1000) });
        // Not awaited: a slow SMTP server would otherwise make known addresses answer later than unknown ones
        if (!offered && mailer.enabled && hasPassword(db, user.id)) {
          void sendQuietly(log, () => sendResetPasswordMail(mailEnv, { to: user.email, userLocale: (user as { locale?: string | null }).locale, link: url }));
        }
      },
    },
    // Only with SMTP: Better Auth sends a mail whenever this is set, and there is nowhere to send it without
    ...(mailer.enabled
      ? {
          emailVerification: {
            sendOnSignUp: true,
            sendVerificationEmail: async ({ user, url }: { user: { email: string; locale?: string | null }; url: string }) => {
              await sendQuietly(log, () => sendVerifyEmailMail(mailEnv, { to: user.email, userLocale: user.locale, link: url }));
            },
          },
        }
      : {}),
    user: {
      // Without SMTP nobody could confirm a new address, so an account whose email is not verified
      // (every password account then) changes it directly; with SMTP the confirmation mail comes with the mail setup
      changeEmail: {
        enabled: true,
        updateEmailWithoutVerification: !mailer.enabled,
        // A verified address is asked first; the link then sends the confirmation to the new one
        sendChangeEmailConfirmation: async ({ user, newEmail, url }) => {
          await sendQuietly(log, () => sendConfirmEmailChangeMail(mailEnv, { to: user.email, userLocale: (user as { locale?: string | null }).locale, newEmail, link: url }));
        },
      },
      additionalFields: {
        // Sign-up may choose it (checked in hooks/databaseHooks.ts); without one it is made from the name
        username: { type: "string", required: false, input: true },
        // input: false keeps them out of Better Auth's own sign-up and update-user routes, which skip our validation
        displayName: { type: "string", required: false, input: false },
        bio: { type: "string", required: false, input: false },
        locale: { type: "string", required: false, input: false },
        timezone: { type: "string", required: false, input: false },
        // Changed through PATCH /api/v1/me/preferences, which validates them
        units: { type: "string", required: false, defaultValue: "original", input: false },
        theme: { type: "string", required: false, defaultValue: "system", input: false },
        showNutrition: { type: "boolean", required: false, defaultValue: true, input: false },
        planView: { type: "string", required: false, defaultValue: "week", input: false },
      },
    },
    account: {
      // Every provider counts as trusted here so that a signed-in user can always link one from the account page.
      // Linking a login to an existing account by email alone is limited to `trust_email` providers by the account
      // hook in hooks/databaseHooks.ts, which also needs the provider's email_verified claim. Better Auth also refuses
      // when the local account's email is not verified (the pre-registration takeover case).
      accountLinking: { enabled: true, trustedProviders: config.auth.oidc.map((provider) => provider.id) },
    },
    // freshAge 0: Better Auth would otherwise refuse listing sessions and unlinking for any session older than a day.
    // The sensitive ones of those (unlink, change email) ask for the password or a recent sign-in (hooks/requestHooks.ts)
    // Refreshed at most hourly (one write per session and hour), so "active ... ago" on the sessions list is close
    session: { expiresIn: Math.round(config.auth.session_days * secondsPerDay), updateAge: sessionUpdateSeconds, freshAge: 0 },
    // Database backups must not hold links that reset a password. Only these: `disableTwoFactor` finds the
    // "trust-device-" entries by their plain name
    verification: { storeIdentifier: { default: "plain", overrides: { "reset-password:": "hashed" } } },
    advanced: {
      useSecureCookies: public_url.startsWith("https:"),
      // Better Auth skips the origin (CSRF) check when NODE_ENV is "test"; stating it keeps the tests honest
      disableOriginCheck: false,
      // Ids are generated by Better Auth; our tables use text keys too
      database: { generateId: () => crypto.randomUUID() },
      // Only the address our own handler resolved (lib/auth/authHandler.ts) counts, never a client's X-Forwarded-For
      ipAddress: { ipAddressHeaders: [clientIpHeader] },
    },
    rateLimit: betterAuthRateLimit(config.auth.rate_limit.enabled),
    // Its warnings repeat what logAuthOutcome says per request ("Invalid password"), so only its errors keep their level.
    // Other arguments may hold request data and are left out, except an error. At "debug", "warn" or "error" it would
    // also print every refused request to the console past this function, so the level stays at "info"
    logger: {
      level: "info",
      log: (level, message, ...args: unknown[]) => {
        const error = args.find((arg) => arg instanceof Error);
        log.log(level === "error" ? "error" : "debug", "auth", `Better Auth: ${message}`, error ? { error } : undefined);
      },
    },
    plugins: [
      admin({ defaultRole: "user", adminRoles: ["admin"] }),
      twoFactor({
        // Read per request, so the name an admin sets in the instance settings shows up in the authenticator app
        get issuer() {
          return readSettings({ db, config }).instanceName;
        },
        accountLockout: twoFactorLockout,
      }),
      genericOAuth({ config: genericOAuthConfigs(config.auth.oidc) }),
    ],
    hooks: { before: beforeRequest(deps), after: afterRequest(deps) },
    databaseHooks: databaseHooks(deps),
  });
}
