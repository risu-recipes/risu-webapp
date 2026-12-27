import { maxDisplayNameLength } from "@risu/shared/user";
import { APIError } from "better-auth/api";

export function isDisplayName(value: unknown): boolean {
  if (typeof value !== "string") {
    return false;
  }
  const length = value.trim().length;
  return length >= 1 && length <= maxDisplayNameLength;
}

/**
 * Better Auth stores core user fields unvalidated: `update-user` is closed, sign-up takes a valid name and no
 * picture
 */
export function refuseUnvalidatedUserFields(path: string, body: Record<string, unknown> | undefined) {
  if (path === "/update-user") {
    throw new APIError("NOT_FOUND");
  }
  if (path === "/sign-up/email" && !isDisplayName(body?.name)) {
    throw new APIError("BAD_REQUEST", { message: `Enter a name of 1 to ${maxDisplayNameLength} characters`, code: "INVALID_NAME" });
  }
  // A chosen URL could show someone else's avatar
  if (path === "/sign-up/email" && body?.image !== undefined) {
    throw new APIError("BAD_REQUEST", { message: "Upload a profile picture after signing up", code: "IMAGE_NOT_ALLOWED" });
  }
}
