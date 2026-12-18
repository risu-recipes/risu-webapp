import { toast } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { accountErrorMessage } from "../../../../utils/auth/accountErrorMessage";

/** Runs a sensitive account update with a pending state and an error toast. */
export function useAccountUpdate() {
  const { t } = useTranslation("settings");
  const [isPending, setIsPending] = useState(false);

  /** Returns an error message, or "" when the update succeeded. */
  const run = async (update: () => Promise<void>): Promise<string> => {
    setIsPending(true);
    try {
      await update();
      return "";
    } catch (err) {
      const message = accountErrorMessage(err, t("accountDialog.updateFailed"));
      toast.danger(message);
      return message;
    } finally {
      setIsPending(false);
    }
  };

  return { isPending, run };
}
