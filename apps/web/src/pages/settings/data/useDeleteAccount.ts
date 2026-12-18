import type { DeleteFailure } from "../../../utils/auth/accountErrorMessage";
import { useState } from "react";
import { signOutOfSession } from "../../../api/auth";
import { deleteAccount } from "../../../api/me";
import { loginPath } from "../../../utils/auth/accessRules";
import { deleteFailure } from "../../../utils/auth/accountErrorMessage";

/** Deleting the own account: how it went, and the way to log in again when the session is too old. */
export function useDeleteAccount() {
  const [isPending, setIsPending] = useState(false);
  const [failure, setFailure] = useState<DeleteFailure | null>(null);

  const submit = async (password?: string): Promise<void> => {
    if (isPending) return;
    setIsPending(true);
    setFailure(null);
    try {
      await deleteAccount(password);
      // The session is gone with the account: start over with a fresh page
      window.location.assign("/");
    } catch (error) {
      console.error(error);
      setFailure(deleteFailure(error));
      setIsPending(false);
    }
  };

  /** A provider-only account proves itself by logging in again, which needs the old session ended first */
  const logInAgain = async (): Promise<void> => {
    await signOutOfSession();
    window.location.assign(loginPath("/settings/data"));
  };

  return { isPending, failure, submit, logInAgain, reset: () => setFailure(null) };
}
