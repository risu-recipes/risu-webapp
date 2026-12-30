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
  // Causes the web reacts to, beyond the plain status codes above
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
  "share_link_limit",
  /** The recipe changed since the editor read it, so its `baseUpdatedAt` is out of date */
  "recipe_changed",
  /** A batch recipe is gone or not visible; nothing changed */
  "recipes_gone",
  /** Same for collections */
  "collections_gone",
  "collection_full",
  /** The meal plan changed since the client read it, and the change would have removed slots */
  "plan_changed",
  /** A household invite is for the user's email address, which they have not confirmed yet */
  "email_not_verified",
  "username_taken",
  /** Connecting AIs is off, because MCP or the API is off in the config */
  "mcp_disabled",
  /** Invite unusable: registration is closed */
  "registration_closed",
  /** Recipe import: not a web address */
  "invalid_url",
  /** Recipe import: the link points to this machine, the local network or a metadata address */
  "blocked_target",
  /** Recipe import: the host name does not resolve */
  "site_not_found",
  /** Recipe import: the site refuses automated requests (401, 403, 429, 451 or a bot challenge) */
  "site_refused",
  /** Recipe import: the site has no such page (404, 410) */
  "page_not_found",
  /** Recipe import: the site answered with a server error (5xx) */
  "site_error",
  "site_timeout",
  "page_too_large",
  /** Recipe import: the link leads to something else, like a PDF or a picture */
  "not_a_web_page",
  /** Recipe import: the connection failed, there were too many redirects or the status was unexpected */
  "unreachable",
  /** No readable recipe on the page */
  "no_recipe_found",
  "unsupported_import",
  /** Damaged, or unpacks too large */
  "import_unreadable",
  /** Over `storage.max_import_mb` */
  "import_too_large",
  "import_busy",
  /** The disk is nearly full, so the server takes no large files and makes no backups */
  "storage_full",
  /** From a newer app version */
  "backup_newer",
  "backup_unreadable",
  /** The backup has no admin in it, so nobody could manage the server after restoring it */
  "backup_without_admin",
  /** `server.max_live_connections` reached; clients retry */
  "server_busy",
  "server_unreachable",
  /** Another server of the community runs a version this one does not understand, or the other way round */
  "server_needs_update",
  "community_unknown",
  "community_invite_invalid",
  "already_in_community",
  /** The admin role is being passed on, and the new admin has not answered yet */
  "community_admin_changing",
  "community_full",
  /** `server.public_url` is not https */
  "community_needs_https",
  "address_not_reachable",
  "food_name_taken",
  /** A recipe source does not answer */
  "source_unreachable",
  /** It answers, but not in a format this server can read */
  "source_unreadable",
  "source_key_refused",
  /** The source was added before */
  "source_exists",
  /** No AI is set up, it is off, or this person may not use it */
  "ai_unavailable",
  /** The person's requests of this month are used up */
  "ai_limit_reached",
  "ai_key_refused",
  /** The account at the provider has no credit left or reached its spending limit */
  "ai_out_of_credit",
  /** The provider is overloaded; Risu tried again before it gave up */
  "ai_busy",
  /** The key reached a limit of the provider, such as the requests per minute or day of a free account */
  "ai_rate_limited",
  /** Any other fault at the provider */
  "ai_provider_error",
  "ai_unreachable",
  /** The model does not exist or does not take such a request */
  "ai_model_refused",
  /** The AI declined or gave no usable answer */
  "ai_failed",
  /** What a suggested change would do is not what the person was shown any more */
  "ai_action_outdated",
  /** Every chosen meal is planned already */
  "plan_nothing_to_fill",
  /** No recipe suits any of the chosen meals */
  "plan_no_recipes",
  /** There is no recipe at all, as on a new server */
  "plan_without_recipes",
  /** `demo.enabled`: nothing can be saved */
  "demo_read_only",
] as const;

export type ErrorCode = (typeof errorCodes)[number];

export interface ApiErrorIssue {
  path: (string | number)[];
  message: string;
}

/** Error body of our own routes */
export interface ApiError {
  error: ErrorCode;
  /** English, for people; clients use `error` */
  message?: string;
  /** For `validation_failed` (fields) and `food_name_taken` (names) */
  issues?: ApiErrorIssue[];
}

export function isApiError(value: unknown): value is ApiError {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  return (errorCodes as readonly unknown[]).includes((value as { error?: unknown }).error);
}

export const apiErrorSchema = z.object({
  error: z.enum(errorCodes),
  message: z.string().optional(),
  issues: z.array(z.object({ path: z.array(z.union([z.string(), z.number()])), message: z.string() })).optional(),
});
