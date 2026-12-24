import type { TwoFactorSetup } from "@/api/auth";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { confirmTwoFactor, startTwoFactor } from "@/api/auth";
import { useAuth } from "@/contexts/authContext";
import { useAuthAction } from "@/hooks/auth/useAuthAction";
import { useBack } from "@/hooks/useBack";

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
  const { isPending, error, clearError, run } = useAuthAction({ keepPending: false });
  const [isOn, setIsOn] = useState(false);

  return {
    setup,
    isOn,
    isPending,
    error,
    clearError,
    start: (password: string) => run(async () => setSetup(await startTwoFactor(password)), t("twoFactorSetup.startFailed")),
    confirm: (code: string) =>
      run(async () => {
        await confirmTwoFactor(code);
        await refresh();
        setIsOn(true);
      }, t("twoFactorSetup.confirmFailed")),
    cancel: leave,
    finish: leave,
  };
}
