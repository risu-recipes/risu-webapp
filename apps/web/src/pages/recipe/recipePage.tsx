import type { FC } from "react";
import type { Recipe } from "@/models/recipe";
import { Button, useOverlayState } from "@heroui/react";
import { Play } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";
import { deleteRecipe } from "@/api/recipes";
import { DeleteDialog } from "@/components/dialogs/deleteDialog/deleteDialog";
import { ReportSheet } from "@/components/dialogs/reportSheet/reportSheet";
import { ActionFooter } from "@/components/layouts/actionFooter/actionFooter";
import { useAuth } from "@/contexts/authContext";
import { RecipePageContext } from "@/contexts/recipePageContext";
import { useBack } from "@/hooks/useBack";
import { useCooked } from "@/hooks/useCooked";
import { useStepProgress } from "@/hooks/useStepProgress";
import { useToastAction } from "@/hooks/useToastAction";
import { ownerName } from "@/utils/ownerName";
import { AddToShoppingList } from "./addToShoppingList/addToShoppingList";
import { SaveButton } from "./community/saveButton";
import { HaveProvider } from "./have/haveContext";
import { MoreLikeThis } from "./moreLikeThis/moreLikeThis";
import { PrintRecipe } from "./print/printRecipe";
import { RecipeActions } from "./recipeActions/recipeActions";
import { RecipeHero } from "./recipeHero/recipeHero";
import { RecipeInfo } from "./recipeInfo/recipeInfo";
import { RecipeSections } from "./recipeSections/recipeSections";
import { parseRecipeTab } from "./recipeTab";
import { useStartCooking } from "./useStartCooking";

interface RecipePageProps {
  recipe: Recipe;
  onReload: () => void;
}

export const RecipePage: FC<RecipePageProps> = ({ recipe, onReload: reload }) => {
  const { t } = useTranslation("recipe");
  const id = recipe.id;
  const back = useBack("/");
  const startCooking = useStartCooking(`/recipe/${id}/cook`);
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const progress = useStepProgress(id);
  // Here for both the count and "Mark as cooked", so marking it updates the count without the live channel
  const cooked = useCooked(id, user !== null);
  const actionsSheet = useOverlayState();
  const reportSheet = useOverlayState();
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);

  const tab = parseRecipeTab(searchParams.get("tab"));

  const { run } = useToastAction();
  const handleDelete = async () => {
    if (await run(() => deleteRecipe(id), { failure: t("deleteFailed") })) back();
  };

  const { amountMultiplier } = progress;
  const isOthers = user !== null && recipe.owner.id !== user.id;
  const canReport = isOthers && recipe.visibility === "public";
  // A saved recipe that is no longer public but still readable (household) must stay unsavable
  const canSave = canReport || (isOthers && recipe.saved);

  return (
    <RecipePageContext value={{ recipe, progress }}>
      <div className="flex flex-1 flex-col">
        <RecipeHero
          recipe={recipe}
          onMore={user ? actionsSheet.open : undefined}
          actions={canSave && <SaveButton recipe={recipe} onChanged={reload} />}
        />
        <div className="bg-background relative -mt-6 flex flex-1 flex-col gap-5 rounded-t-card px-5 pt-4 pb-6 lg:mt-0 lg:pt-6">
          <RecipeInfo recipe={recipe} cooked={cooked} onChanged={reload} />
          <HaveProvider>
            <RecipeSections />
          </HaveProvider>
          <MoreLikeThis key={id} recipeId={id} />
        </div>
        <ActionFooter>
          {user && <AddToShoppingList recipe={recipe} amountMultiplier={amountMultiplier} />}
          <Button
            variant="primary"
            fullWidth
            onPress={startCooking}
          >
            <Play fill="currentColor" />
            {tab === "steps" ? t("continueCooking") : t("startCooking")}
          </Button>
        </ActionFooter>
      </div>
      <PrintRecipe />
      {user && (
        <RecipeActions
          recipe={recipe}
          isOwner={recipe.owner.id === user.id}
          isOpen={actionsSheet.isOpen}
          onOpenChange={actionsSheet.setOpen}
          onChanged={reload}
          onCooked={cooked.cookedNow}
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
        title={t("deleteDialog.title")}
        description={t("deleteDialog.description", { title: recipe.title })}
      />
    </RecipePageContext>
  );
};
