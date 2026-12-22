import { toast } from "@heroui/react";
import { useState } from "react";
import { apiErrorMessage } from "../utils/apiErrorMessage";

/**
 * Runs an action with a pending state and tells the outcome in a toast: `success` when it
 * is given, the error's own message (or `failure`) when it fails. A second call while one runs is ignored.
 * `errorMessage` turns a failure into its message (the default knows the account and admin codes); a call may pass
 * its own.
 */
export function useToastAction(errorMessage: (error: unknown, fallback: string) => string = apiErrorMessage) {
  const [isPending, setIsPending] = useState(false);

  /** Resolves with whether the action succeeded */
  const run = async (action: () => Promise<unknown>, messages: { success?: string; failure: string; errorMessage?: typeof errorMessage }): Promise<boolean> => {
    if (isPending) return false;
    setIsPending(true);
    try {
      await action();
      if (messages.success) toast.success(messages.success);
      return true;
    } catch (error) {
      console.error(error);
      toast.danger((messages.errorMessage ?? errorMessage)(error, messages.failure));
      return false;
    } finally {
      setIsPending(false);
    }
  };

  return { isPending, run };
}
