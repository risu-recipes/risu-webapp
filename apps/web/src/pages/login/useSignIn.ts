import { useTranslation } from "react-i18next";
import { signInWithProvider } from "../../api/auth";
import { useAuthAction } from "../../hooks/useAuthAction";
import { banOfError } from "../../utils/auth/banDetails";

/**
 * Sign-in actions of the login and registration pages: the shared pending state and error of
 * `useAuthAction`, plus the login at an OIDC provider. `returnTo` is where the provider sends the person back to.
 */
export function useSignIn(inviteToken?: string, returnTo?: string) {
  const { t } = useTranslation("auth");
  const action = useAuthAction();

  /** Leaves for the login page of an OIDC provider */
  const signInWithOidc = (provider: { id: string; name: string }) =>
    action.run(() => signInWithProvider(provider.id, inviteToken, returnTo), t("errors.providerFailed", { name: provider.name }));

  return {
    isLoading: action.isPending,
    error: action.error,
    isBanned: action.isBanned,
    /** The reason and end date of the ban, when the sign-in was refused with them */
    ban: banOfError(action.failure),
    clearError: action.clearError,
    signIn: action.run,
    signInWithOidc,
  };
}
