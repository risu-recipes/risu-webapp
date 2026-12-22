import type { Db } from "../../db/connection";
import type { loadConfig } from "../config/loadConfig";
import type { Mailer } from "../email/mailer";
import type { Logger } from "../logging/logger";
import { inviteHeader } from "@risu/shared/admin";
import { branding } from "@risu/shared/branding";
import { maxPasswordLength, minPasswordLength } from "@risu/shared/user";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { addOAuthServerContext, APIError, createAuthMiddleware, getOAuthState, getSessionFromCtx } from "better-auth/api";
import { admin, genericOAuth, twoFactor } from "better-auth/plugins";
import { count, eq } from "drizzle-orm";
import * as schema from "../../db/schema";
import { resetLinkMinutes, sendConfirmEmailChangeMail, sendQuietly, sendResetPasswordMail, sendVerifyEmailMail } from "../email/mails";
import { clientIpHeader } from "../http/clientIpHeader";
import { readSettings } from "../instance/settings";
import { claimInvite, findInviteByToken, findOpenInvite, setInviteUser } from "../invites/invites";
import { clientIpOf, logAuthOutcome } from "./authLog";
import { explainBan } from "./bannedNotice";
import { isRealUser, isReservedEmail } from "./deletedUser";
import { hasAccounts, hasPassword } from "./logins";
import { genericOAuthConfigs, oidcProviderIdOf } from "./oidc";
import { admitOidcSignUp } from "./oidcAdmission";
import { syncAdminGroup } from "./oidcRoles";
import { emailVerifiedOfLogin, groupsOfLogin } from "./oidcScope";
import { checkCountedPassword, clearPasswordFailures, countPasswordCheck, refuseLockedPassword } from "./passwordLockout";
import { betterAuthRateLimit } from "./rateLimits";
import { offerResetLink } from "./resetLinks";
import { refuseTooManyResetMails } from "./resetRequests";
import { inSetupScope } from "./setupScope";
import { refuseUnvalidatedUserFields } from "./userFields";
import { newUsername } from "./usernameOfNewUser";
import { refuseTooManyVerifyMails } from "./verifyRequests";

export type Auth = ReturnType<typeof createAuth>;

const secondsPerDay = 24 * 60 * 60;
const signUpPath = "/sign-up/email";

const socialSignInPath = "/sign-in/social";
const changeEmailPath = "/change-email";
const unlinkAccountPath = "/unlink-account";
const freshSessionMs = 10 * 60 * 1000;

// Wrong codes: 5 in a row lock the second step for the account (Better Auth also ends a sign-in attempt after 5 wrong codes)
const twoFactorLockout = { enabled: true, maxFailedAttempts: 5, durationSeconds: 15 * 60 };

function refuseReservedEmail(email: unknown): void {
  if (typeof email === "string" && isReservedEmail(email)) {
    throw new APIError("BAD_REQUEST", { message: "This email address cannot be used", code: "EMAIL_RESERVED" });
  }
}

function inviteToken(headers: Headers | undefined): string | undefined {
  return headers?.get(inviteHeader)?.trim() || undefined;
}

/** Whether the OIDC login in progress was started by a signed-in user linking a provider (`/link-social`) */
async function isOidcLinkRequest(): Promise<boolean> {
  const state = await getOAuthState<{ link?: unknown }>();
  return Boolean(state?.link);
}

/** The invite token of the request that started the OIDC login in progress (see the `/sign-in/social` hook) */
async function oidcInviteToken(): Promise<string | undefined> {
  const state = await getOAuthState<{ serverContext?: { inviteToken?: unknown } }>();
  const token = state?.serverContext?.inviteToken;
  return typeof token === "string" ? token : undefined;
}

export interface AuthHooks {
  /** Someone signed up with an instance invite; `inviteId` is the invite that was used */
  inviteAccepted?: (inviteId: string, userId: string) => void;
  /** A session was deleted: signed out, revoked, or ended by a ban or a password reset */
  sessionEnded?: (session: { id: string; userId: string }) => void;
  /** The user logged out their other sessions (or all of them) themselves */
  loggedOutEverywhere?: (userId: string) => void;
  /** The password was changed, or reset with a reset link */
  passwordChanged?: (userId: string) => void;
  /** Tests swap the slow scrypt hash for a cheap one; the app always uses Better Auth's own */
  passwordHasher?: { hash: (password: string) => Promise<string>; verify: (data: { hash: string; password: string }) => Promise<boolean> };
}

const sessionUpdateSeconds = 60 * 60;

function emailTakenByOther(db: Db, email: string, userId: string): boolean {
  const owner = db.select({ id: schema.user.id }).from(schema.user).where(eq(schema.user.email, email.trim().toLowerCase())).get();
  return owner !== undefined && owner.id !== userId;
}

const logOutEverywherePaths = new Set(["/revoke-other-sessions", "/revoke-sessions"]);

/** Better Auth wired to our database and config */
export function createAuth(config: Pick<ReturnType<typeof loadConfig>, "auth" | "server" | "defaults" | "email">, db: Db, mailer: Mailer, log: Logger, hooks: AuthHooks = {}) {
  const { public_url } = config.server;
  const settings = () => readSettings({ db, config });
  const userCount = () => db.select({ value: count() }).from(schema.user).where(isRealUser).get()?.value ?? 0;
  const mailEnv = { db, config, mailer };
  const oidcProviders = new Map(config.auth.oidc.map((provider) => [provider.id, provider]));

  return betterAuth({
    secret: config.auth.secret,
    baseURL: public_url,
    basePath: "/api/auth",
    appName: branding.name,
    trustedOrigins: [new URL(public_url).origin],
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
        const url = `${public_url.replace(/\/$/, "")}/reset-password/${token}`;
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
        // Sign-up may choose it (checked in the hooks below); without one it is made from the name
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
      },
    },
    account: {
      // Every provider counts as trusted here so that a signed-in user can always link one from the account page.
      // Linking a login to an existing account by email alone is limited to `trust_email` providers by the account
      // hook below, which also needs the provider's email_verified claim. Better Auth also refuses when the local account's email is not verified (the pre-registration
      // takeover case).
      accountLinking: { enabled: true, trustedProviders: config.auth.oidc.map((provider) => provider.id) },
    },
    // freshAge 0: Better Auth would otherwise refuse listing sessions and unlinking for any session older than a day.
    // The sensitive ones of those (unlink, change email) ask for the password or a recent sign-in in the hook below
    // Refreshed at most hourly (one write per session and hour), so "active ... ago" on the sessions list is close
    session: { expiresIn: Math.round(config.auth.session_days * secondsPerDay), updateAge: sessionUpdateSeconds, freshAge: 0 },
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
          return settings().instanceName;
        },
        accountLockout: twoFactorLockout,
      }),
      genericOAuth({ config: genericOAuthConfigs(config.auth.oidc) }),
    ],
    hooks: {
      // The first account is created by the setup flow only, never by a plain sign-up
      before: createAuthMiddleware(async (ctx) => {
        // A stolen session alone must not be able to move the account to another address or remove a way to log in
        async function requireReauth(ctx: Parameters<Parameters<typeof createAuthMiddleware>[0]>[0]) {
          const current = await getSessionFromCtx(ctx);
          if (!current) {
            return;
          }
          const accounts = await ctx.context.internalAdapter.findAccounts(current.user.id);
          const credential = accounts.find((account) => account.providerId === "credential" && account.password);
          if (credential?.password) {
            const given = typeof ctx.body?.currentPassword === "string" ? ctx.body.currentPassword : "";
            // A missing password is not a guess, so it does not count towards the lockout
            if (!given) {
              throw new APIError("FORBIDDEN", { message: "Enter your current password", code: "WRONG_PASSWORD" });
            }
            const hash = credential.password;
            const check = await checkCountedPassword(db, log, current.user.email, () => ctx.context.password.verify({ hash, password: given }), clientIpOf(ctx));
            if (check.retryAfter > 0) {
              const retryAfter = String(check.retryAfter);
              throw new APIError("TOO_MANY_REQUESTS", { message: "Too many wrong passwords. Try again later.", code: "PASSWORD_LOCKED", retryAfter: check.retryAfter }, { "Retry-After": retryAfter });
            }
            if (!check.ok) {
              throw new APIError("FORBIDDEN", { message: "Enter your current password", code: "WRONG_PASSWORD" });
            }
            return;
          }
          if (Date.now() - new Date(current.session.createdAt).getTime() > freshSessionMs) {
            throw new APIError("FORBIDDEN", { message: "Sign in again first", code: "REAUTH_REQUIRED" });
          }
        }

        // Better Auth only keeps the last account; but a password is no way in while password login is off, and
        // neither is a provider the instance no longer offers, so one usable way has to stay
        async function refuseUnlinkingLastUsable(ctx: Parameters<Parameters<typeof createAuthMiddleware>[0]>[0]) {
          const current = await getSessionFromCtx(ctx);
          const accountId: unknown = ctx.body?.accountId;
          if (!current || typeof accountId !== "string") {
            return;
          }
          const accounts = await ctx.context.internalAdapter.findAccounts(current.user.id);
          const isUsable = (account: (typeof accounts)[number]) => (account.providerId === "credential" ? config.auth.password_login && Boolean(account.password) : oidcProviders.has(account.providerId));
          if (accounts.some((account) => account.id === accountId) && !accounts.some((account) => account.id !== accountId && isUsable(account))) {
            throw new APIError("BAD_REQUEST", { message: "This is the only way left to log in", code: "LAST_LOGIN_METHOD" });
          }
        }

        // Better Auth's bare password check is served over HTTP but counts nothing towards the lockout; nothing here uses it
        if (ctx.path === "/verify-password") {
          throw new APIError("NOT_FOUND");
        }
        refuseUnvalidatedUserFields(ctx.path, ctx.body);
        await refuseLockedPassword(db, log, ctx);
        refuseTooManyResetMails(db, config.auth.rate_limit.enabled, ctx);
        refuseTooManyVerifyMails(db, config.auth.rate_limit.enabled, ctx);
        // A posted ID token signs in without the callback, where the registration, invite and setup rules run
        if ((ctx.path === socialSignInPath || ctx.path === "/link-social") && ctx.body?.idToken) {
          throw new APIError("BAD_REQUEST", { message: "Sign in through the provider's login page", code: "ID_TOKEN_SIGN_IN_DISABLED" });
        }
        // An OIDC login is a browser round trip, so the invite is carried in the flow state (set here, not by the client)
        if (ctx.path === socialSignInPath) {
          const token = inviteToken(ctx.headers ?? ctx.request?.headers);
          if (token) {
            await addOAuthServerContext({ inviteToken: token });
          }
          return;
        }
        if (ctx.path === changeEmailPath) {
          refuseReservedEmail(ctx.body?.newEmail);
          await requireReauth(ctx);
          // Without mail Better Auth answers success for a taken address and changes nothing, so the person would think
          // it worked; with mail it sends nothing either way, and the address's owner is not told about the attempt
          const userId = (await getSessionFromCtx(ctx))?.user.id;
          if (!mailer.enabled && userId && typeof ctx.body?.newEmail === "string" && emailTakenByOther(db, ctx.body.newEmail, userId)) {
            throw new APIError("UNPROCESSABLE_ENTITY", { message: "This email address cannot be used", code: "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL" });
          }
          return;
        }
        if (ctx.path === unlinkAccountPath) {
          await requireReauth(ctx);
          await refuseUnlinkingLastUsable(ctx);
          return;
        }
        if (ctx.path !== signUpPath || inSetupScope()) {
          return;
        }
        if (userCount() === 0) {
          throw new APIError("FORBIDDEN", { message: "Set up the instance first" });
        }
        const { registration } = settings();
        if (registration === "closed") {
          throw new APIError("FORBIDDEN", { message: "Registration is closed" });
        }
        if (registration === "invite") {
          const token = inviteToken(ctx.headers ?? ctx.request?.headers);
          const invite = token ? findOpenInvite(db, token) : null;
          if (!invite) {
            throw new APIError("FORBIDDEN", { message: "You need a valid invite to sign up" });
          }
          const email = typeof ctx.body?.email === "string" ? ctx.body.email.toLowerCase() : "";
          if (invite.email && invite.email !== email) {
            throw new APIError("FORBIDDEN", { message: "This invite is for a different email address" });
          }
        }
      }),
      after: createAuthMiddleware(async (ctx) => {
        await countPasswordCheck(db, log, ctx);
        // Before explainBan, which throws its own refusal
        await logAuthOutcome(log, db, ctx);
        explainBan(db, ctx);
        // Logging out everywhere also takes the API keys, so a leaked key goes with a leaked session
        const session = ctx.context.session;
        if (logOutEverywherePaths.has(ctx.path) && session && !(ctx.context.returned instanceof APIError)) {
          hooks.loggedOutEverywhere?.(session.user.id);
        }
        if (ctx.path === "/change-password" && session && !(ctx.context.returned instanceof APIError)) {
          hooks.passwordChanged?.(session.user.id);
        }
      }),
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user, context) => {
            refuseReservedEmail(user.email);
            const username = newUsername(db, user);
            // A provider that sends no name claim would leave the person nameless wherever others see them
            user = { ...user, username, name: user.name?.trim() ? user.name : username };
            const providerId = oidcProviderIdOf(context);
            if (userCount() === 0) {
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
              admitOidcSignUp(db, { provider, registration: settings().registration, email: user.email, inviteToken: await oidcInviteToken() });
              return { data: user };
            }
            if (context?.path === signUpPath && !inSetupScope()) {
              const { registration } = settings();
              const token = inviteToken(context.headers ?? context.request?.headers);
              const invite = token ? findInviteByToken(db, token) : null;
              // In invite mode the before hook checked the address already. While registration is open an invite is not needed, but one
              // that is meant for this address is still claimed, so the admin sees it used and hears who joined.
              const meantForUser = registration === "invite" || !invite?.email || invite.email === user.email.toLowerCase();
              // Claiming is a single UPDATE, so a token can only be used once even when sign-ups race
              const claimed = invite && meantForUser && claimInvite(db, invite.id);
              if (registration === "invite" && !claimed) {
                throw new APIError("FORBIDDEN", { message: "You need a valid invite to sign up", code: "INVITE_REQUIRED" });
              }
            }
            return { data: user };
          },
          after: async (created, context) => {
            const token = context?.path === signUpPath ? inviteToken(context.headers ?? context.request?.headers) : oidcProviderIdOf(context) ? await oidcInviteToken() : undefined;
            const invite = token ? findInviteByToken(db, token) : null;
            if (invite?.usedAt && !invite.usedBy) {
              setInviteUser(db, invite.id, created.id);
              hooks.inviteAccepted?.(invite.id, created.id);
            }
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
    },
  });
}
