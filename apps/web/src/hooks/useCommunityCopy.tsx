import type { CommunityRecipeMeta } from "@risu/shared/community";
import { toast } from "@heroui/react";
import { BookOpen } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { copyCommunityRecipe } from "@/api/communities";
import { toastAction } from "@/utils/toastAction";
import { useToastAction } from "./useToastAction";

/** The viewer's copy of a recipe of another server: saves one as an own recipe and says so with a way there, or opens the one there is. */
export function useCommunityCopy({ server, id, myCopyId }: Pick<CommunityRecipeMeta, "server" | "id" | "myCopyId">) {
  const { t } = useTranslation("communities");
  const navigate = useNavigate();
  const { isPending, run } = useToastAction();
  // The recipe is not loaded again after saving, so the new copy is remembered here
  const [savedId, setSavedId] = useState<string | null>(null);
  const copyId = savedId ?? myCopyId;

  const save = () =>
    run(
      async () => {
        const copy = await copyCommunityRecipe(server.key, id);
        setSavedId(copy.id);
        toast.success(t("copy.saved"), { actionProps: toastAction(BookOpen, t("copy.open"), () => navigate(`/recipe/${copy.id}`)) });
      },
      { failure: t("copy.failed") }
    );

  return { isPending, hasCopy: copyId !== null, save, open: () => void navigate(`/recipe/${copyId}`) };
}
