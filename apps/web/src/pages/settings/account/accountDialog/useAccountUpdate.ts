import type { Dispatch, SetStateAction } from "react";
import { toast } from "@heroui/react";
import { LogIn } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { isApiRequestError } from "@/api/client";
import { apiErrorMessage } from "@/utils/apiErrorMessage";
import { isReauthError, logInAgain } from "@/utils/auth/reauth";
import { toastAction } from "@/utils/toastAction";

/** How an update went: done, or failed with the field the error belongs to (none when it was told in a toast) */
export type UpdateOutcome<F extends string> = { done: true } | { done: false; field?: F; message: string };

/** Error codes of a wrong current password and of a new password the server refuses */
export const WRONG_PASSWORD_CODES = ["INVALID_PASSWORD", "WRONG_PASSWORD", "wrong_password"];
export const WEAK_PASSWORD_CODES = ["PASSWORD_TOO_SHORT", "PASSWORD_TOO_LONG"];

/** A change handler that also clears the field's error: a field marked invalid keeps the form from submitting */
export function clearingError<E extends Record<string, string>>(field: keyof E, setValue: (value: string) => void, setErrors: Dispatch<SetStateAction<E>>) {
  return (value: string) => {
    setValue(value);
    setErrors((errors) => (errors[field] ? { ...errors, [field]: "" } : errors));
  };
}

/**
 * Runs a sensitive account update with a pending state. An error whose code is listed in `fieldCodes` belongs to
 * that field and is only returned, for the form to show there; any other is a toast, with "Log in again" when the
 * server wants a recent login.
 */
export function useAccountUpdate<F extends string = never>(fieldCodes: Partial<Record<F, readonly string[]>> = {}) {
  const { t } = useTranslation("settings");
  const [isPending, setIsPending] = useState(false);

  const fieldOf = (error: unknown): F | undefined => {
    if (!isApiRequestError(error) || !error.code) return undefined;
    const code = error.code;
    return (Object.keys(fieldCodes) as F[]).find((field) => fieldCodes[field]?.includes(code));
  };

  const run = async (update: () => Promise<void>): Promise<UpdateOutcome<F>> => {
    setIsPending(true);
    try {
      await update();
      return { done: true };
    } catch (error) {
      const message = apiErrorMessage(error, t("accountDialog.updateFailed"));
      const field = fieldOf(error);
      if (field) return { done: false, field, message };
      const actionProps = isReauthError(error) ? toastAction(LogIn, t("accountDialog.logInAgain"), () => void logInAgain("/settings/account")) : undefined;
      toast.danger(message, actionProps && { actionProps });
      return { done: false, message };
    } finally {
      setIsPending(false);
    }
  };

  return { isPending, run };
}
