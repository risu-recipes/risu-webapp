import type { Recipe } from "@risu/shared/recipe";
import { toast } from "@heroui/react";
import { BookOpen } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { toastAction } from "@/utils/toastAction";
import { useToastAction } from "./useToastAction";

export type CommunityCopy = ReturnType<typeof useCommunityCopy>;

/** The viewer's own copy of a recipe from elsewhere. `makeCopy` takes it from there, or from the meal plan */
export function useCommunityCopy(myCopyId: string | null, makeCopy: () => Promise<Pick<Recipe, "id">>) {
  const { t } = useTranslation("communities");
  const navigate = useNavigate();
  const { isPending, run } = useToastAction();
  // The recipe is not loaded again after saving, so the new copy is remembered here
  const [savedId, setSavedId] = useState<string | null>(null);
  const copyId = savedId ?? myCopyId;

  const save = () =>
    run(
      async () => {
        const copy = await makeCopy();
        setSavedId(copy.id);
        toast.success(t("copy.saved"), { actionProps: toastAction(BookOpen, t("copy.open"), () => navigate(`/recipe/${copy.id}`)) });
      },
      { failure: t("copy.failed") }
    );

  return { isPending, hasCopy: copyId !== null, save, open: () => void navigate(`/recipe/${copyId}`) };
}
