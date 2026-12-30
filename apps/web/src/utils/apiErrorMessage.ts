import type { ErrorCode } from "@risu/shared/errors";
import { isApiRequestError } from "../api/client";
import { i18n } from "../i18n/i18n";
import { errorMessage } from "./errorMessage";
import { retryWhen } from "./retryWait";

/** Error codes (ours and Better Auth's) to message keys; others get the action's fallback */
export const errorMessageKeys = {
  INVALID_EMAIL_OR_PASSWORD: "auth:errors.invalidCredential",
  INVALID_PASSWORD: "auth:errors.wrongPassword",
  WRONG_PASSWORD: "auth:errors.wrongPassword",
  INVALID_EMAIL: "common:validation.emailInvalid",
  USER_ALREADY_EXISTS: "auth:errors.emailInUse",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "auth:errors.emailInUse",
  PASSWORD_TOO_SHORT: "auth:errors.weakPassword",
  PASSWORD_TOO_LONG: "auth:errors.weakPassword",
  INVITE_REQUIRED: "auth:errors.registrationRestricted",
  INVALID_CODE: "auth:errors.invalidCode",
  INVALID_BACKUP_CODE: "auth:errors.invalidCode",
  TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE: "auth:errors.tooManyRequests",
  PASSWORD_LOCKED: "auth:errors.passwordLocked",
  RESET_MAIL_LIMIT: "auth:errors.resetMailLimit",
  VERIFY_MAIL_LIMIT: "auth:errors.verifyMailLimit",
  SESSION_NOT_FRESH: "auth:errors.requiresRecentLogin",
  REAUTH_REQUIRED: "auth:errors.requiresRecentLogin",
  BANNED_USER: "auth:errors.userDisabled",
  INVALID_TOKEN: "auth:errors.linkExpired",
  INVALID_TWO_FACTOR_COOKIE: "auth:errors.twoFactorExpired",
  SESSION_MISSING: "auth:errors.sessionMissing",
  USERNAME_INVALID: "common:username.errors.invalid",
  USERNAME_RESERVED: "common:username.errors.reserved",
  USERNAME_TAKEN: "common:username.errors.taken",
  LAST_LOGIN_METHOD: "settings:linked.lastWay",
  // No answer at all
  network: "auth:errors.network",
  wrong_password: "auth:errors.wrongPassword",
  reauth_required: "auth:errors.requiresRecentLogin",
  rate_limited: "auth:errors.tooManyRequests",
  username_taken: "common:username.errors.taken",
  last_admin: "settings:errors.lastAdmin",
  own_account: "settings:errors.ownAccount",
  not_found: "settings:errors.notFound",
  forbidden: "settings:errors.forbidden",
  conflict: "settings:errors.conflict",
  email_not_configured: "settings:errors.emailNotConfigured",
  email_failed: "settings:errors.emailFailed",
  unsupported_image: "settings:errors.unsupportedImage",
  image_too_large: "settings:errors.imageTooLarge",
  registration_closed: "settings:errors.registrationClosed",
  no_recipe_found: "editor:importUrl.errors.noRecipe",
  site_not_found: "editor:importUrl.errors.siteNotFound",
  site_refused: "editor:importUrl.errors.siteRefused",
  page_not_found: "editor:importUrl.errors.pageNotFound",
  site_error: "editor:importUrl.errors.siteError",
  site_timeout: "editor:importUrl.errors.siteTimeout",
  page_too_large: "editor:importUrl.errors.pageTooLarge",
  not_a_web_page: "editor:importUrl.errors.notAWebPage",
  unreachable: "editor:importUrl.errors.unreachable",
  blocked_target: "editor:importUrl.errors.notAllowed",
  invalid_url: "editor:importUrl.errors.invalid",
  already_in_household: "household:errors.alreadyInHousehold",
  manager_must_hand_over: "household:errors.managerMustHandOver",
  unsupported_import: "settings:fileImport.refusedTitle",
  import_unreadable: "settings:fileImport.refusedTitle",
  import_too_large: "settings:fileImport.tooLargeTitle",
  import_busy: "settings:errors.importBusy",
  storage_full: "settings:errors.storageFull",
  backup_newer: "admin:backups.errors.newer",
  backup_unreadable: "admin:backups.errors.unreadable",
  backup_without_admin: "admin:backups.errors.withoutAdmin",
  food_name_taken: "foods:errors.nameTaken",
  recipes_gone: "selection:errors.gone",
  collections_gone: "selection:errors.collectionsGone",
  collection_full: "selection:errors.collectionFull",
  recipe_not_shared: "mealPlan:toast.recipeNotShared",
  server_unreachable: "communities:errors.serverUnreachable",
  server_needs_update: "communities:errors.needsUpdate",
  community_unknown: "communities:errors.unknown",
  community_invite_invalid: "communities:errors.inviteInvalid",
  already_in_community: "communities:errors.already",
  community_admin_changing: "communities:errors.adminChanging",
  community_full: "communities:errors.full",
  community_needs_https: "communities:errors.needsHttps",
  address_not_reachable: "communities:errors.addressNotReachable",
  source_unreachable: "sources:errors.unreachable",
  source_unreadable: "sources:errors.unreadable",
  source_key_refused: "sources:errors.keyRefused",
  source_exists: "sources:errors.exists",
  ai_unavailable: "ai:errors.unavailable",
  ai_limit_reached: "ai:limitReached",
  ai_key_refused: "ai:errors.keyRefused",
  ai_out_of_credit: "ai:errors.outOfCredit",
  ai_busy: "ai:errors.busy",
  ai_rate_limited: "ai:errors.rateLimited",
  ai_provider_error: "ai:errors.providerError",
  ai_unreachable: "ai:errors.unreachable",
  ai_model_refused: "ai:errors.modelRefused",
  ai_failed: "ai:errors.failed",
  ai_action_outdated: "ai:errors.actionOutdated",
  plan_nothing_to_fill: "ai:errors.nothingToFill",
  plan_no_recipes: "ai:errors.noRecipes",
  plan_without_recipes: "ai:errors.withoutRecipes",
  demo_read_only: "common:demoReadOnly",
} as const;

/** No text on purpose: a field or screen handles these, or the action's own fallback says enough */
export const genericErrorCodes: readonly ErrorCode[] = [
  "unauthorized",
  "validation_failed",
  "payload_too_large",
  "internal",
  "insufficient_scope",
  "share_link_limit",
  "recipe_changed",
  "plan_changed",
  "email_not_verified",
  "mcp_disabled",
  "server_busy",
];

type MessageKey = (typeof errorMessageKeys)[keyof typeof errorMessageKeys];

/** Texts for codes that mean something else on one screen; passed as `overrides` */
export type ErrorMessageOverrides = Partial<Record<string, string>>;

const isKnownCode = (code: string): code is keyof typeof errorMessageKeys => Object.hasOwn(errorMessageKeys, code);

/**
 * The server's own message is technical English, so it is never shown. A 429 without a code is a rate limit; an
 * error that is not a failed request keeps its own message.
 */
export function apiErrorMessage(error: unknown, fallback: string, overrides?: ErrorMessageOverrides): string {
  if (!isApiRequestError(error)) return errorMessage(error, fallback);
  // Only the wait messages have {{when}}; i18next ignores it for the others
  const options = { when: retryWhen(error) };
  if (error.code) {
    const override = overrides?.[error.code];
    if (override) return i18n.t(override as MessageKey, options);
    if (isKnownCode(error.code)) return i18n.t(errorMessageKeys[error.code], options);
  }
  if (error.status === 429) return i18n.t("auth:errors.tooManyRequests", options);
  return fallback;
}
