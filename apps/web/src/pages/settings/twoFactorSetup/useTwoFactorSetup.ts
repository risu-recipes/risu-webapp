import type { TwoFactorSetup } from "../../../api/auth";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { confirmTwoFactor, startTwoFactor } from "../../../api/auth";
import { useAuth } from "../../../contexts/authContext";
import { useBack } from "../../../hooks/useBack";
import { apiErrorMessage } from "../../../utils/apiErrorMessage";

/**
 * Setting up two-factor: the password starts it (secret and backup codes), the first valid code turns it on.
 * Once on, the backup codes get a step of their own (`isOn`) until `finish` leaves the page.
 */
export function useTwoFactorSetup() {
  const { t } = useTranslation("settings");
  // Going back instead of on to the page it came from: Back there must not open the setup again
  const leave = useBack("/settings/account/two-factor");
  const { refresh } = useAuth();
  const [setup, setSetup] = useState<TwoFactorSetup | null>(null);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isOn, setIsOn] = useState(false);

  const run = async (action: () => Promise<void>, fallback: string): Promise<void> => {
    if (isPending) return;
    setIsPending(true);
    setError(null);
    try {
      await action();
    } catch (failure) {
      console.error(failure);
      setError(apiErrorMessage(failure, fallback));
    } finally {
      setIsPending(false);
    }
  };

  return {
    setup,
    isOn,
    isPending,
    error,
    clearError: () => setError(null),
    start: (password: string) => run(async () => setSetup(await startTwoFactor(password)), t("twoFactorSetup.startFailed")),
    confirm: (code: string) =>
      run(async () => {
        await confirmTwoFactor(code);
        await refresh();
        setIsOn(true);
      }, t("twoFactorSetup.startFailed")),
    cancel: leave,
    finish: leave,
  };
}
