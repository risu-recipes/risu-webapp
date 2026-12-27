import { useTranslation } from "react-i18next";
import { signInWithProvider } from "@/api/auth";
import { banOfError } from "@/utils/auth/banDetails";
import { useAuthAction } from "./useAuthAction";

/** `returnTo` is where the OIDC provider sends the person back to */
export function useSignIn(inviteToken?: string, returnTo?: string) {
  const { t } = useTranslation("auth");
  const action = useAuthAction();

  const signInWithOidc = (provider: { id: string; name: string }) =>
    action.run(() => signInWithProvider(provider.id, inviteToken, returnTo), t("errors.providerFailed", { name: provider.name }));

  return {
    isLoading: action.isPending,
    error: action.error,
    isBanned: action.isBanned,
    ban: banOfError(action.failure),
    clearError: action.clearError,
    signIn: action.run,
    signInWithOidc,
  };
}
