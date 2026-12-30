import type { FormGuard } from "@/hooks/useFormGuard";
import type { RecipeDraft } from "@/models/recipe";
import { toast } from "@heroui/react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { usePhotoEditor } from "@/hooks/usePhotoEditor";
import { useToastAction } from "@/hooks/useToastAction";
import { noPictures } from "@/pages/addRecipe/recipeEditor/useRecipeEditor";
import { buildSavePayload } from "@/pages/addRecipe/utils/editorRecipe";
import { storeRecipe } from "@/pages/addRecipe/utils/storeRecipe";
import { validateRecipe } from "@/pages/addRecipe/utils/validateRecipe";
import { generateId } from "@/utils/idUtils";
import { photoFailureMessage } from "@/utils/photos/photoFailure";

interface SavePreviewInput {
  recipe: RecipeDraft;
  cover?: File;
  guard: FormGuard;
  /** The recipe needs a change before it can be saved */
  onProblem: () => void;
}

export function useSavePreview({ recipe, cover, guard, onProblem }: SavePreviewInput) {
  const { t } = useTranslation("editor");
  const navigate = useNavigate();
  const photo = usePhotoEditor(noPictures);
  const { isPending, run } = useToastAction();
  /** So a save whose answer got lost is not repeated */
  const [createId] = useState(generateId);

  const { pick } = photo;
  useEffect(() => {
    if (cover) void pick(cover);
  }, [cover, pick]);

  const save = async () => {
    const payload = buildSavePayload(recipe);
    if (validateRecipe(payload).length > 0) {
      onProblem();
      return;
    }
    await run(async () => {
      const { id, photoError } = await storeRecipe({ createId }, payload, photo);
      if (photoError) toast.danger(photoFailureMessage(photoError));
      guard.allowLeaving();
      navigate(`/recipe/${id}`, { replace: true });
    }, { failure: t("page.saveFailed") });
  };

  return { photo, isSaving: isPending, save };
}
