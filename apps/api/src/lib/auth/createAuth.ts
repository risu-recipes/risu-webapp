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

// 5 wrong codes lock the second step (Better Auth also ends the sign-in attempt)
const twoFactorLockout = { enabled: true, maxFailedAttempts: 5, durationSeconds: 15 * 60 };

const sessionUpdateSeconds = 60 * 60;

export function createAuth(deps: AuthDeps) {
  const { config, db, mailer, log, hooks } = deps;
  const { public_url } = config.server;
  const mailEnv = { db, config, mailer };

  let isSetUp = false;

  const auth = betterAuth({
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
      // Clears the lockout (reset is the way out) and disconnects AI apps
      onPasswordReset: async ({ user }) => {
        clearPasswordFailures(db, user.email);
        hooks.passwordChanged?.(user.id);
      },
      // Admin-requested links go to lib/admin/users.ts. OIDC-only accounts get none, so the mailbox cannot bypass the
      // provider
      sendResetPassword: async ({ user, token }) => {
        const url = appUrl(config, `/reset-password/${token}`);
        const offered = offerResetLink({ url, expiresAt: new Date(Date.now() + resetLinkMinutes * 60 * 1000) });
        // Not awaited: timing would reveal known addresses
        if (!offered && mailer.enabled && hasPassword(db, user.id)) {
          void sendQuietly(log, () => sendResetPasswordMail(mailEnv, { to: user.email, userLocale: (user as { locale?: string | null }).locale, link: url }));
        }
      },
    },
    // Better Auth sends mail whenever this is set, so only with SMTP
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
      // Without SMTP unverified accounts change email directly; with SMTP it is confirmed by mail
      changeEmail: {
        enabled: true,
        updateEmailWithoutVerification: !mailer.enabled,
        // A verified address confirms first, then the new one
        sendChangeEmailConfirmation: async ({ user, newEmail, url }) => {
          await sendQuietly(log, () => sendConfirmEmailChangeMail(mailEnv, { to: user.email, userLocale: (user as { locale?: string | null }).locale, newEmail, link: url }));
        },
      },
      additionalFields: {
        // Checked in hooks/databaseHooks.ts; made from the name if absent
        username: { type: "string", required: false, input: true },
        // input: false keeps them out of Better Auth's sign-up and update-user, which skip our validation
        displayName: { type: "string", required: false, input: false },
        bio: { type: "string", required: false, input: false },
        locale: { type: "string", required: false, input: false },
        timezone: { type: "string", required: false, input: false },
        // Changed via PATCH /api/v1/me/preferences, which validates
        units: { type: "string", required: false, defaultValue: "original", input: false },
        theme: { type: "string", required: false, defaultValue: "system", input: false },
        showNutrition: { type: "boolean", required: false, defaultValue: true, input: false },
        planView: { type: "string", required: false, defaultValue: "week", input: false },
      },
    },
    account: {
      // All trusted so signed-in users can link any. Linking by email alone is limited to `trust_email` in
      // databaseHooks.ts
      accountLinking: { enabled: true, trustedProviders: config.auth.oidc.map((provider) => provider.id) },
    },
    // freshAge 0: else sessions over a day old cannot list or unlink; requestHooks.ts guards the sensitive ones.
    // Hourly updateAge
    session: { expiresIn: Math.round(config.auth.session_days * secondsPerDay), updateAge: sessionUpdateSeconds, freshAge: 0 },
    // Backups must not hold reset links. Only these: `disableTwoFactor` finds "trust-device-" by plain name
    verification: { storeIdentifier: { default: "plain", overrides: { "reset-password:": "hashed" } } },
    advanced: {
      useSecureCookies: public_url.startsWith("https:"),
      // Better Auth skips the CSRF origin check under NODE_ENV=test; keep tests honest
      disableOriginCheck: false,
      // Text ids, like our tables
      database: { generateId: () => crypto.randomUUID() },
      // Only our resolved address, never a client's X-Forwarded-For
      ipAddress: { ipAddressHeaders: [clientIpHeader] },
    },
    rateLimit: betterAuthRateLimit(config.auth.rate_limit.enabled),
    // Drops other arguments, as they may hold request data, and lowers warnings, as they repeat logAuthOutcome. The
    // level stays at "info": "debug", "warn" and "error" would print every refused request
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
        // Read per request so an admin's new instance name shows up. Better Auth also reads it while it is set up, when
        // a database with pending migrations has no settings yet
        get issuer() {
          return isSetUp ? readSettings({ db, config }).instanceName : undefined;
        },
        accountLockout: twoFactorLockout,
      }),
      genericOAuth({ config: genericOAuthConfigs(config.auth.oidc) }),
    ],
    hooks: { before: beforeRequest(deps), after: afterRequest(deps) },
    databaseHooks: databaseHooks(deps),
  });
  isSetUp = true;
  return auth;
}
