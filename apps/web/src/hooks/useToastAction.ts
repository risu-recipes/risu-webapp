import { toast } from "@heroui/react";
import { useState } from "react";
import { apiErrorMessage } from "../utils/apiErrorMessage";

/** A second call while one runs is ignored */
export function useToastAction(errorMessage: (error: unknown, fallback: string) => string = apiErrorMessage) {
  const [isPending, setIsPending] = useState(false);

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
