import { maxDisplayNameLength } from "@risu/shared/user";
import { APIError } from "better-auth/api";

/** Whether `value` is a name we let people show to others */
export function isDisplayName(value: unknown): boolean {
  if (typeof value !== "string") {
    return false;
  }
  const length = value.trim().length;
  return length >= 1 && length <= maxDisplayNameLength;
}

/**
 * Better Auth's own routes store the core user fields without our validation. Profile and avatar have their own
 * routes, so `update-user` is closed, and sign-up only takes a name that follows the display name rule and no picture.
 */
export function refuseUnvalidatedUserFields(path: string, body: Record<string, unknown> | undefined) {
  if (path === "/update-user") {
    throw new APIError("NOT_FOUND");
  }
  if (path === "/sign-up/email" && !isDisplayName(body?.name)) {
    throw new APIError("BAD_REQUEST", { message: `Enter a name of 1 to ${maxDisplayNameLength} characters`, code: "INVALID_NAME" });
  }
  // Only the avatar upload sets the picture; a chosen URL could show someone else's avatar
  if (path === "/sign-up/email" && body?.image !== undefined) {
    throw new APIError("BAD_REQUEST", { message: "Upload a profile picture after signing up", code: "IMAGE_NOT_ALLOWED" });
  }
}
