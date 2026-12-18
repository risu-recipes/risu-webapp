import type { TwoFactorSetup } from "../../../api/auth";
import { toast } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { confirmTwoFactor, startTwoFactor } from "../../../api/auth";
import { useAuth } from "../../../contexts/authContext";
import { accountErrorMessage } from "../../../utils/auth/accountErrorMessage";

/** Setting up two-factor: the password starts it (secret and backup codes), the first valid code turns it on. */
export function useTwoFactorSetup() {
  const { t } = useTranslation("settings");
  const navigate = useNavigate();
  const { refresh } = useAuth();
  const [setup, setSetup] = useState<TwoFactorSetup | null>(null);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (action: () => Promise<void>, fallback: string): Promise<void> => {
    if (isPending) return;
    setIsPending(true);
    setError(null);
    try {
      await action();
    } catch (failure) {
      console.error(failure);
      setError(accountErrorMessage(failure, fallback));
    } finally {
      setIsPending(false);
    }
  };

  return {
    setup,
    isPending,
    error,
    clearError: () => setError(null),
    start: (password: string) => run(async () => setSetup(await startTwoFactor(password)), t("twoFactorSetup.startFailed")),
    confirm: (code: string) =>
      run(async () => {
        await confirmTwoFactor(code);
        await refresh();
        toast.success(t("twoFactorSetup.enabled"));
        navigate("/settings/security");
      }, t("twoFactorSetup.startFailed")),
    cancel: () => navigate("/settings/security"),
  };
}
