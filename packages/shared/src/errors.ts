import { z } from "zod";

export const errorCodes = [
  "not_found",
  "unauthorized",
  "forbidden",
  "conflict",
  "validation_failed",
  "rate_limited",
  "payload_too_large",
  "internal",
  // Specific causes the web reacts to, on top of the plain status codes above
  "email_not_configured",
  "email_failed",
  "wrong_password",
  "reauth_required",
  "last_admin",
  /** An admin tried to ban or delete their own account */
  "own_account",
  "already_in_household",
  "manager_must_hand_over",
  "unsupported_image",
  "image_too_large",
  "recipe_not_shared",
  "insufficient_scope",
  /** A recipe has as many working share links as it may have */
  "share_link_limit",
  /** The recipe changed since the editor read it (its `baseUpdatedAt` is out of date) */
  "recipe_changed",
  /** One of the recipes of a batch is gone, or was never there for the viewer; nothing was changed */
  "recipes_gone",
  /** The same for the collections of a batch */
  "collections_gone",
  /** A collection would hold more recipes than it can */
  "collection_full",
  /** The meal plan changed since the client read it, and the change would have removed slots */
  "plan_changed",
  /** A household invite is for the user's email address, which they have not confirmed yet */
  "email_not_verified",
  /** Someone else has the username */
  "username_taken",
  /** Connecting AIs over OAuth is turned off (MCP or the API is off in the config) */
  "mcp_disabled",
  /** Registration is closed, so an invite could not be used */
  "registration_closed",
  /** The link of a recipe import is not a web address */
  "invalid_url",
  /** The link of a recipe import points at an address the server may not call (this machine, the local network, metadata) */
  "blocked_target",
  /** The website of a recipe import does not exist: its host name does not resolve */
  "site_not_found",
  /** The site of a recipe import refuses automated requests (401, 403, 429, 451 or a bot challenge) */
  "site_refused",
  /** The site of a recipe import has no page at the address (404, 410) */
  "page_not_found",
  /** The site of a recipe import answered with a server error (5xx) */
  "site_error",
  /** The site of a recipe import did not answer in time */
  "site_timeout",
  /** The page of a recipe import is larger than the server reads */
  "page_too_large",
  /** The link of a recipe import leads to something other than a web page (a PDF, a picture) */
  "not_a_web_page",
  /** The page of a recipe import could not be read for another reason: the connection failed, too many redirects, an unexpected status */
  "unreachable",
  /** The page loaded, but it has no recipe in a form Risu can read */
  "no_recipe_found",
  /** The file of an import from a file is none of the formats the server reads */
  "unsupported_import",
  /** The file of an import is of a known kind but damaged, or unpacks to more than the server allows */
  "import_unreadable",
  /** The file of an import is larger than `storage.max_import_mb` */
  "import_too_large",
  /** Another import of the user is still running */
  "import_busy",
  /** The server's disk is nearly full, so it takes no large files and makes no backups */
  "storage_full",
  /** The backup to restore was made by a newer version of the app, whose database this one cannot read */
  "backup_newer",
  /** The backup to restore is damaged or not a database of the app */
  "backup_unreadable",
  /** Nobody could manage the server with the backup to restore: it has no admin in it */
  "backup_without_admin",
  /** As many live connections are open as the server takes (`server.max_live_connections`); clients try again by themselves */
  "server_busy",
  /** Another server of a community does not answer */
  "server_unreachable",
  /** Another server of a community runs a version this one does not understand, or the other way round */
  "server_needs_update",
  /** The server asked is not in the community the request names */
  "community_unknown",
  /** The invite to a community was used, has expired or never existed */
  "community_invite_invalid",
  /** This server already is in the community */
  "already_in_community",
  /** The admin role of the community is being passed on, and the new admin has not answered yet */
  "community_admin_changing",
  /** The community has as many servers as it can have */
  "community_full",
  /** Communities need an address with https, and `server.public_url` has none */
  "community_needs_https",
  /** The community's admin server could not reach this server at its address */
  "address_not_reachable",
  /** Another food already has one of the names or spellings of a food an admin saves */
  "food_name_taken",
] as const;

export type ErrorCode = (typeof errorCodes)[number];

export interface ApiErrorIssue {
  path: (string | number)[];
  message: string;
}

/** Body of every error response of our own routes (`/api/v1/*`) */
export interface ApiError {
  error: ErrorCode;
  /** For people, in English; clients decide on `error` */
  message?: string;
  /** Which fields were wrong, for `validation_failed`, or which names are taken, for `food_name_taken` */
  issues?: ApiErrorIssue[];
}

export function isApiError(value: unknown): value is ApiError {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  return (errorCodes as readonly unknown[]).includes((value as { error?: unknown }).error);
}

/** The error body as a schema, for the API documentation and for checking answers */
export const apiErrorSchema = z.object({
  error: z.enum(errorCodes),
  message: z.string().optional(),
  issues: z.array(z.object({ path: z.array(z.union([z.string(), z.number()])), message: z.string() })).optional(),
});
