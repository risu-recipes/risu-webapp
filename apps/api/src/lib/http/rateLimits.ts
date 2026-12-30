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
  /** Visitors only, all public content. A page load takes up to 4; pictures are not counted */
  visitor: { window: 60, max: 120 },
  // Images get more room, as a shared recipe page loads the recipe once and a picture per step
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
  /** Per email address, with or without an account: sending the verification mail again */
  verifyMail: { window: 60 * 60, max: 3 },
  /** Per household */
  householdInvite: { window: 24 * 60 * 60, max: 20 },
  /** Anyone may register an MCP client, so per address; an app registers once and then reuses its client */
  oauthRegister: { window: 60 * 60, max: 20 },
  /** Each authorization keeps a request for 30 minutes, so per address; a person starts a few at most */
  oauthAuthorize: { window: 60, max: 30 },
  oauthToken: { window: 60, max: 30 },
  /** Per user: each test sends a request from the server to the webhook's URL */
  webhookTest: { window: 60, max: 10 },
  /** Requests that servers may send without being known here */
  peerOpen: { window: 60, max: 30 },
  /** Per server of a community */
  peerReport: { window: 60 * 60, max: 30 },
  /** Per user: each one makes this server call another address */
  communityJoin: { window: 60, max: 20 },
  /** Per user: each one fetches a recipe with all its pictures from another server */
  communityCopy: { window: 60, max: 20 },
  /** Per user: each one makes this server read a list of recipes from another address */
  sourceRead: { window: 60, max: 20 },
  /** Per user: each import fetches a page (and a picture) from the internet */
  recipeImportUrl: { window: 60, max: 10 },
  /** Per user: each one asks the AI provider, which may take minutes and costs money */
  ai: { window: 60, max: 10 },
  /** Per admin: each one asks the provider or an address they entered */
  aiSetup: { window: 60, max: 20 },
} satisfies Record<string, RateRule>;

/** Admin-set in `auth.rate_limit`; fixed windows match the setting names */
export function configuredRateLimits(config: { auth: Pick<Config["auth"], "rate_limit"> }) {
  return {
    /** Per API key */
    apiKey: { window: 60, max: config.auth.rate_limit.api_key_per_minute },
    upload: { window: 10 * 60, max: config.auth.rate_limit.uploads_per_10_minutes },
  } satisfies Record<string, RateRule>;
}

// Better Auth prunes the shared table by the longest window it knows
const longestWindow = Math.max(...Object.values(rateLimits).map((rule) => rule.window));

/** Replaces its default 3 requests per 10 seconds */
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
      // Fake route so Better Auth's cleanup keeps our longer windows
      "/risu-longest-window": { window: longestWindow, max: 1 },
    },
  };
}
