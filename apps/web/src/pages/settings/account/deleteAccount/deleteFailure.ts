import { isApiRequestError } from "@/api/client";
import { isReauthError } from "@/utils/auth/reauth";

/** What went wrong deleting the own account that the dialog shows itself; anything else is a toast */
export type DeleteFailure = "wrongPassword" | "reauth";

/** The failure the delete dialog reacts to, or null for one it only tells in a toast */
export function deleteFailure(error: unknown): DeleteFailure | null {
  if (isReauthError(error)) return "reauth";
  if (isApiRequestError(error) && error.code === "wrong_password") return "wrongPassword";
  return null;
}
