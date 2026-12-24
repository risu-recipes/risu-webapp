import { toast } from "@heroui/react";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { isApiRequestError } from "@/api/client";
import { listSaved, requestPublic, unsaveRecipe } from "@/api/saved";
import { useAuth } from "@/contexts/authContext";
import { useAsync } from "@/hooks/useAsync";
import { useToastAction } from "@/hooks/useToastAction";
import { apiErrorMessage } from "@/utils/apiErrorMessage";
import { askedRecently } from "@/utils/recipeUtils/savedRequest";

/**
 * The saved entry of a recipe that cannot be opened (gone, or no longer public), with the two things
 * to do about it: ask its owner to make it public again, or remove it from the saved recipes.
 */
export function useSavedEntry(recipeId: string) {
  const { t } = useTranslation("recipe");
  const { user } = useAuth();
  const navigate = useNavigate();
  const { isPending, run } = useToastAction();
  const [asked, setAsked] = useState(false);
  const userId = user?.id;
  const load = useCallback(() => (userId ? listSaved() : Promise.resolve([])), [userId]);
  const { data, error, isLoading, retry } = useAsync(load);
  const entry = data?.find((saved) => saved.recipeId === recipeId && !saved.available) ?? null;

  const ask = async () => {
    if (!entry?.askable) return;
    try {
      await requestPublic(recipeId);
      toast.success(t("unavailable.requested", { name: entry.owner.displayName }));
    } catch (error) {
      console.error(error);
      if (!(isApiRequestError(error) && error.status === 429)) {
        toast.danger(apiErrorMessage(error, t("unavailable.requestFailed")));
        return;
      }
    }
    setAsked(true);
  };

  const remove = () =>
    run(
      async () => {
        await unsaveRecipe(recipeId);
        navigate("/", { replace: true });
      },
      { success: t("unavailable.removed"), failure: t("unavailable.removeFailed") }
    );

  return {
    entry,
    /** Set when the saved list could not be loaded, so a missing entry does not mean deleted */
    error,
    retry,
    isLoading,
    isPending,
    hasAsked: asked || askedRecently(entry?.requestedAt ?? null),
    ask,
    remove,
  };
}
