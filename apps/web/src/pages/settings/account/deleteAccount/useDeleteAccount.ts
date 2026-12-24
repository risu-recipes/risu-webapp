import type { DeleteFailure } from "./deleteFailure";
import { toast } from "@heroui/react";
import { useState } from "react";
import { deleteAccount } from "@/api/me";
import { i18n } from "@/i18n/i18n";
import { apiErrorMessage } from "@/utils/apiErrorMessage";
import { logInAgain } from "@/utils/auth/reauth";
import { clearDeviceData } from "@/utils/clearDeviceData";
import { deleteFailure } from "./deleteFailure";

/**
 * Deleting the own account: a wrong password or a too old session for the dialog to show (with the way to log in
 * again), any other failure as a toast.
 */
export function useDeleteAccount() {
  const [isPending, setIsPending] = useState(false);
  const [failure, setFailure] = useState<DeleteFailure | null>(null);

  const submit = async (password?: string): Promise<void> => {
    if (isPending) return;
    setIsPending(true);
    setFailure(null);
    try {
      await deleteAccount(password);
      clearDeviceData();
      // The session is gone with the account: start over with a fresh page
      window.location.assign("/");
    } catch (error) {
      console.error(error);
      const failure = deleteFailure(error);
      setFailure(failure);
      if (!failure) toast.danger(apiErrorMessage(error, i18n.t("settings:deleteAccount.failed")));
      setIsPending(false);
    }
  };

  return { isPending, failure, submit, logInAgain: () => logInAgain("/settings/account"), reset: () => setFailure(null) };
}
