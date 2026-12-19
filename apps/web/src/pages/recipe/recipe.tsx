import type { FC } from "react";
import { Button, toast, useOverlayState } from "@heroui/react";
import { Play } from "lucide-react";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { deleteRecipe } from "../../api/recipes";
import { ActionFooter } from "../../components/actionFooter/actionFooter";
import { DeleteDialog } from "../../components/deleteDialog/deleteDialog";
import { ErrorState } from "../../components/errorState/errorState";
import { RecipeLoading } from "../../components/loading/recipeLoading";
import { PrivateRecipe } from "../../components/privateRecipe/privateRecipe";
import { useAuth } from "../../contexts/authContext";
import { RecipePageContext } from "../../contexts/recipePageContext";
import { useBack } from "../../hooks/useBack";
import { useRecipe } from "../../hooks/useRecipe";
import { useStepProgress } from "../../hooks/useStepProgress";
import { ownerName } from "../../utils/ownerName";
import { AddToShoppingList } from "./addToShoppingList/addToShoppingList";
import { ReportSheet } from "./community/reportSheet";
import { SaveButton } from "./community/saveButton";
import { RecipeActions } from "./recipeActions/recipeActions";
import { RecipeHero } from "./recipeHero/recipeHero";
import { RecipeInfo } from "./recipeInfo/recipeInfo";
import { RecipeSections } from "./recipeSections/recipeSections";
import { parseRecipeTab } from "./recipeTab";
import { UnavailableRecipe } from "./unavailable/unavailableRecipe";

export const RecipeView: FC = () => {
  const { t } = useTranslation("recipe");
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const back = useBack("/");
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const { recipe, isLoading, error, retry, reload } = useRecipe(id);
  const progress = useStepProgress(id);
  const actionsSheet = useOverlayState();
  const reportSheet = useOverlayState();
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);

  const tab = parseRecipeTab(searchParams.get("tab"));

  const handleDelete = useCallback(async () => {
    try {
      await deleteRecipe(id);
      back();
    } catch (error) {
      console.error(error);
      toast.danger(t("deleteFailed"));
    }
  }, [id, back, t]);

  if (isLoading) {
    return <RecipeLoading />;
  }

  if (error === "not-found") {
    return <UnavailableRecipe id={id} />;
  }

  if (error === "private") {
    return <PrivateRecipe />;
  }

  if (error || !recipe) {
    return <ErrorState onRetry={retry} />;
  }

  const { amountMultiplier } = progress;
  const isOthers = user !== null && recipe.owner.id !== user.id;
  const canReport = isOthers && recipe.visibility === "public";
  // A saved recipe that is no longer public but still readable (household) must stay unsavable
  const canSave = canReport || (isOthers && recipe.saved);

  return (
    <RecipePageContext.Provider value={{ recipe, progress }}>
      <div className="flex flex-1 flex-col">
        <RecipeHero
          recipe={recipe}
          onMore={user ? actionsSheet.open : undefined}
          actions={canSave && <SaveButton recipe={recipe} onChanged={reload} />}
        />
        <div className="bg-background relative -mt-6 flex flex-1 flex-col gap-5 rounded-t-card px-5 pt-4 pb-6 lg:mt-0 lg:pt-6">
          <RecipeInfo recipe={recipe} onChanged={reload} />
          <RecipeSections />
        </div>
        <ActionFooter>
          {user && <AddToShoppingList recipe={recipe} amountMultiplier={amountMultiplier} />}
          <Button
            variant="primary"
            fullWidth
            onPress={() => navigate(`/recipe/${id}/cook`)}
          >
            <Play fill="currentColor" />
            {tab === "steps" ? t("continueCooking") : t("startCooking")}
          </Button>
        </ActionFooter>
      </div>
      {user && (
        <RecipeActions
          recipe={recipe}
          isOwner={recipe.owner.id === user.id}
          isOpen={actionsSheet.isOpen}
          onOpenChange={actionsSheet.setOpen}
          onChanged={reload}
          onDelete={() => {
            actionsSheet.close();
            setIsDeleteDialogOpen(true);
          }}
          onReport={() => {
            actionsSheet.close();
            reportSheet.open();
          }}
        />
      )}
      {canReport && (
        <ReportSheet
          targetId={recipe.id}
          title={recipe.title}
          ownerName={ownerName(recipe.owner.id, recipe.owner.displayName)}
          isOpen={reportSheet.isOpen}
          onOpenChange={reportSheet.setOpen}
        />
      )}
      <DeleteDialog
        isOpen={isDeleteDialogOpen}
        onClose={() => setIsDeleteDialogOpen(false)}
        onDelete={handleDelete}
        input={recipe.title}
        title={t("deleteDialog.title")}
        description={t("deleteDialog.description", { title: recipe.title })}
      />
    </RecipePageContext.Provider>
  );
};
