import { isApiRequestError } from "@/api/client";
import { isReauthError } from "@/utils/auth/reauth";

/** Shown by the dialog; anything else is a toast */
export type DeleteFailure = "wrongPassword" | "reauth";

export function deleteFailure(error: unknown): DeleteFailure | null {
  if (isReauthError(error)) return "reauth";
  if (isApiRequestError(error) && error.code === "wrong_password") return "wrongPassword";
  return null;
}
