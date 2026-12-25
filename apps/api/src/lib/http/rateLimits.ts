import type { BetterAuthOptions } from "better-auth";
import type { Config } from "../config/loadConfig";
import type { RateRule } from "./rateLimit";

/** Per client address unless the rule says otherwise */
export const rateLimits = {
  signIn: { window: 60, max: 10 },
  signUp: { window: 60, max: 5 },
  twoFactor: { window: 60, max: 10 },
  passwordResetRequest: { window: 900, max: 5 },
  passwordReset: { window: 60, max: 10 },
  changeEmail: { window: 900, max: 5 },
  setup: { window: 60, max: 5 },
  accountDelete: { window: 60, max: 5 },
  setPassword: { window: 60, max: 5 },
  inviteCheck: { window: 60, max: 20 },
  /** Per address: API keys and access tokens that do not exist (or expired or were revoked) */
  refusedBearer: { window: 60, max: 20 },
  // The sign-up and profile forms ask while the person types (debounced)
  usernameCheck: { window: 60, max: 30 },
  /** Per household manager: the invite sheet searches while the person types (debounced) */
  inviteeSearch: { window: 60, max: 60 },
  /**
   * All public content together, for visitors only. Opening the app on a page takes at most 4 of these, a search one
   * per pause in typing. Pictures are not counted: a page of results has dozens
   */
  visitor: { window: 60, max: 120 },
  // A shared recipe page loads the recipe once and a picture per step, so images get more room
  sharedRecipe: { window: 60, max: 60 },
  sharedImage: { window: 60, max: 300 },
  report: { window: 900, max: 5 },
  calendarFeed: { window: 60, max: 30 },
  backupCreate: { window: 900, max: 5 },
  backupDownload: { window: 60, max: 10 },
  logDownload: { window: 60, max: 10 },
  dataExport: { window: 900, max: 5 },
  /** Per user: each upload of an import file may be hundreds of megabytes */
  dataImport: { window: 900, max: 10 },
  /** Per email address, whether or not it has an account */
  resetMail: { window: 60 * 60, max: 3 },
  /** Per email address, whether or not it has an account: "Send link again" for the verification mail */
  verifyMail: { window: 60 * 60, max: 3 },
  /** Per household */
  householdInvite: { window: 24 * 60 * 60, max: 20 },
  /** Anyone may register an MCP client, so per address; an app registers once and then reuses its client */
  oauthRegister: { window: 60 * 60, max: 20 },
  /** Each authorization keeps a request for 30 minutes, so per address; a person starts a few at most */
  oauthAuthorize: { window: 60, max: 30 },
  /** The OAuth token endpoint: an app exchanges a code or refreshes about once an hour */
  oauthToken: { window: 60, max: 30 },
  /** Per user: each test sends a request from the server to the webhook's URL */
  webhookTest: { window: 60, max: 10 },
  /** What a server answers to others without knowing them: who it is, and what an invite is for */
  peerOpen: { window: 60, max: 30 },
  /** Per server of a community */
  peerReport: { window: 60 * 60, max: 30 },
  /** Per user: each one makes this server call another address */
  communityJoin: { window: 60, max: 20 },
  /** Per user: each one fetches a recipe with all its pictures from another server */
  communityCopy: { window: 60, max: 20 },
  /** Per user: each import fetches a page (and a picture) from the internet */
  recipeImportUrl: { window: 60, max: 10 },
} satisfies Record<string, RateRule>;

/** The two limits an admin sets in `auth.rate_limit`; their windows are fixed, so the setting names can say them */
export function configuredRateLimits(config: { auth: Pick<Config["auth"], "rate_limit"> }) {
  return {
    /** Per API key */
    apiKey: { window: 60, max: config.auth.rate_limit.api_key_per_minute },
    /** Per user: recipe covers, step pictures and avatars */
    upload: { window: 10 * 60, max: config.auth.rate_limit.uploads_per_10_minutes },
  } satisfies Record<string, RateRule>;
}

// Better Auth deletes rows of the shared `rate_limit` table that are older than the longest window it knows of
const longestWindow = Math.max(...Object.values(rateLimits).map((rule) => rule.window));

/** Better Auth's `rateLimit` option: its own routes use these instead of its defaults (3 requests per 10 seconds) */
export function betterAuthRateLimit(enabled: boolean): NonNullable<BetterAuthOptions["rateLimit"]> {
  return {
    enabled,
    storage: "database",
    customRules: {
      "/sign-in/*": rateLimits.signIn,
      "/sign-up/*": rateLimits.signUp,
      "/two-factor/*": rateLimits.twoFactor,
      "/request-password-reset": rateLimits.passwordResetRequest,
      "/reset-password": rateLimits.passwordReset,
      "/change-email": rateLimits.changeEmail,
      "/send-verification-email": rateLimits.passwordResetRequest,
      // No such route: it only tells Better Auth's clean-up to keep our longer windows (a day for invites)
      "/risu-longest-window": { window: longestWindow, max: 1 },
    },
  };
}
