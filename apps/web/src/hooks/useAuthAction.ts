import { useState } from "react";
import { useTranslation } from "react-i18next";
import { isApiRequestError } from "../api/client";
import { isBannedError } from "../pages/login/authErrors";
import { apiErrorMessage } from "../utils/apiErrorMessage";

interface Options {
  /** Stay pending after a success; the page leaves (or the auth state changes) by itself */
  keepPending?: boolean;
}

/**
 * Runs an auth action (sign-in, sign-up, reset) with one pending state and an error message
 * to show in the form. A second call while one runs is ignored.
 */
export function useAuthAction({ keepPending = true }: Options = {}) {
  const { t } = useTranslation("auth");
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isBanned, setIsBanned] = useState(false);
  const [failure, setFailure] = useState<unknown>(null);

  /** Resolves with whether the action succeeded; `fallback` is the message for errors without one of their own */
  const run = async (action: () => Promise<unknown>, fallback?: string): Promise<boolean> => {
    if (isPending) return false;
    setIsPending(true);
    setError(null);
    setFailure(null);
    try {
      await action();
      if (!keepPending) setIsPending(false);
      return true;
    } catch (caught) {
      console.error(caught);
      setIsBanned(isBannedError(caught));
      setFailure(caught);
      // A server error with a message of its own (a rate limit, a lock) beats the fallback
      setError(fallback === undefined ? apiErrorMessage(caught, t("errors.signInFailed")) : isApiRequestError(caught) ? apiErrorMessage(caught, fallback) : fallback);
      setIsPending(false);
      return false;
    }
  };

  return {
    isPending,
    error,
    /** What was thrown, for callers that treat some errors differently */
    failure,
    isBanned,
    run,
    clearError: () => {
      setError(null);
      setFailure(null);
      setIsBanned(false);
    },
  };
}
