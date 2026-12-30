import type { Recipe } from "@risu/shared/recipe";
import type { RecipeDraft } from "@/models/recipe";
import type { AttachedRecipe } from "@/utils/aiChat/aiChat";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { isApiRequestError } from "@/api/client";
import { createRecipe, updateRecipe } from "@/api/recipes";
import { copyRecipe } from "@/api/saved";
import { useAuth } from "@/contexts/authContext";
import { useToastAction } from "@/hooks/useToastAction";
import { buildSavePayload } from "@/pages/addRecipe/utils/editorRecipe";
import { attachedRecipe } from "@/utils/aiChat/aiChat";
import { markSaved } from "@/utils/aiChat/chatStore";
import { apiErrorMessage } from "@/utils/apiErrorMessage";

/** Further changes in the chat then go on from what was saved */
export function useSaveSuggestion(messageId: string) {
  const { t } = useTranslation("ai");
  const viewerId = useAuth().user?.id;
  const { isPending, run } = useToastAction((error, fallback) => (isApiRequestError(error) && error.code === "recipe_changed" ? t("chat.changedElsewhere") : apiErrorMessage(error, fallback)));
  /** So trying again after a failure does not copy twice */
  const copyIdRef = useRef<string | undefined>(undefined);

  const save = (store: () => Promise<Recipe>, success: string) =>
    run(async () => markSaved(messageId, attachedRecipe(await store(), viewerId)), { success, failure: t("chat.saveFailed") });

  return {
    isPending,
    saveNew: (content: RecipeDraft) =>
      // One saved before, such as from the editor, stays as it is: it may have changes the chat knows nothing of
      save(async () => (await createRecipe(buildSavePayload(content), messageId)).recipe, t("chat.recipeSaved")),
    saveChanges: (content: RecipeDraft, of: AttachedRecipe) => save(() => updateRecipe(of.id, content, of.updatedAt), t("chat.changesSaved")),
    /** The copy brings the pictures along */
    saveCopy: (content: RecipeDraft, of: AttachedRecipe) =>
      save(async () => {
        copyIdRef.current ??= (await copyRecipe(of.id)).id;
        return updateRecipe(copyIdRef.current, { ...content, visibility: "private", rating: null });
      }, t("chat.copySaved")),
  };
}
