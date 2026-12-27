import type { FC } from "react";
import { Button, buttonVariants } from "@heroui/react";
import { Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router";
import { NotFound } from "@/components/states/notFound/notFound";
import { PageState } from "@/components/states/pageState/pageState";
import { useAuth } from "@/contexts/authContext";
import { detachBackup, getBackupDrafts } from "@/utils/recipeUtils/recipeBackups";

/** `/add-recipe` history state: the backup a new recipe starts from */
export interface NewRecipeState {
  draftId?: string;
}

/** For a missing recipe; unsaved changes on this device can continue as a new recipe */
export const DeletedRecipe: FC<{ recipeId: string }> = ({ recipeId }) => {
  const { t } = useTranslation(["editor", "recipe", "common"]);
  const navigate = useNavigate();
  const userId = useAuth().user?.id;
  const [draftId, setDraftId] = useState<string>();

  useEffect(() => {
    // Not during render: a closing editor stores its draft only as it unmounts
    // eslint-disable-next-line react/set-state-in-effect
    if (userId) setDraftId(getBackupDrafts(userId, recipeId).at(-1)?.id);
  }, [userId, recipeId]);

  if (!userId || !draftId) return <NotFound />;

  const openAsNew = () => {
    detachBackup(userId, draftId);
    navigate("/add-recipe", { replace: true, state: { draftId } satisfies NewRecipeState });
  };
  return (
    <PageState
      icon={Trash2}
      title={t("recipe:deleted.title")}
      actions={(
        <>
          <Button variant="primary" onPress={openAsNew}>{t("deletedRecipe.open")}</Button>
          <Link to="/" className={buttonVariants({ variant: "secondary" })}>{t("common:actions.backToRecipes")}</Link>
        </>
      )}
    >
      {t("deletedRecipe.description")}
    </PageState>
  );
};
