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
  /** Which fields were wrong, for `validation_failed` */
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
