import type { CommunityRecipe } from "@risu/shared/community";
import type { FC, ReactNode } from "react";
import type { CommunityCopy } from "@/hooks/useCommunityCopy";
import type { Recipe } from "@/models/recipe";
import { Button, useOverlayState } from "@heroui/react";
import { BookCheck, BookCopy, CalendarPlus, Play } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";
import { ReportSheet } from "@/components/dialogs/reportSheet/reportSheet";
import { ActionFooter } from "@/components/layouts/actionFooter/actionFooter";
import { RecipePageContext } from "@/contexts/recipePageContext";
import { useStepProgress } from "@/hooks/useStepProgress";
import { communityProgressKey } from "@/utils/recipeUtils/communityRecipe";
import { AddToMealPlanSheet } from "../recipe/addToMealPlan/addToMealPlanSheet";
import { PrintRecipe } from "../recipe/print/printRecipe";
import { RecipeHero } from "../recipe/recipeHero/recipeHero";
import { RecipeSections } from "../recipe/recipeSections/recipeSections";
import { parseRecipeTab } from "../recipe/recipeTab";
import { useStartCooking } from "../recipe/useStartCooking";
import { CommunityRecipeActions } from "./communityRecipeActions";
import { CommunityRecipeInfo } from "./communityRecipeInfo";

interface CommunityRecipePageProps {
  recipe: Recipe;
  remote: CommunityRecipe;
  copy: CommunityCopy;
  cookPath: string;
  /** False when nobody would get the report */
  canReport: boolean;
  /** Below the facts */
  notice?: ReactNode;
}

/** A recipe from elsewhere: as Discover shows it, or as the meal plan keeps it */
export const CommunityRecipePage: FC<CommunityRecipePageProps> = ({ recipe, remote, copy, cookPath, canReport, notice }) => {
  const { t } = useTranslation(["communities", "recipe"]);
  const { server, id } = remote;
  const startCooking = useStartCooking(cookPath);
  const [searchParams] = useSearchParams();
  const tab = parseRecipeTab(searchParams.get("tab"));
  const progress = useStepProgress(communityProgressKey(server.key, id));
  const actionsSheet = useOverlayState();
  const planSheet = useOverlayState();
  const reportSheet = useOverlayState();

  return (
    <RecipePageContext value={{ recipe, progress, stepPictureUrls: remote.stepPictureUrls }}>
      <div className="flex flex-1 flex-col">
        <RecipeHero
          recipe={recipe}
          coverUrl={remote.coverUrl}
          onMore={actionsSheet.open}
          actions={(
            <>
              <Button isIconOnly variant="secondary" aria-label={t("recipe:addToPlan.title")} onPress={planSheet.open}>
                <CalendarPlus />
              </Button>
              <Button
                isIconOnly
                variant="secondary"
                aria-label={t(copy.hasCopy ? "copy.openLabel" : "copy.label", { title: recipe.title })}
                isPending={copy.isPending}
                onPress={() => (copy.hasCopy ? copy.open() : void copy.save())}
              >
                {copy.hasCopy ? <BookCheck className="text-accent-ink" /> : <BookCopy />}
              </Button>
            </>
          )}
        />
        <div className="bg-background relative -mt-6 flex flex-1 flex-col gap-5 rounded-t-card px-5 pt-4 pb-6 lg:mt-0 lg:pt-6">
          <CommunityRecipeInfo recipe={recipe} remote={remote} />
          {notice}
          <RecipeSections />
        </div>
        <ActionFooter>
          <Button variant="primary" fullWidth onPress={startCooking}>
            <Play fill="currentColor" />
            {tab === "steps" ? t("recipe:continueCooking") : t("recipe:startCooking")}
          </Button>
        </ActionFooter>
      </div>
      <PrintRecipe />
      <CommunityRecipeActions title={recipe.title} copy={copy} isOpen={actionsSheet.isOpen} onOpenChange={actionsSheet.setOpen} onReport={canReport ? reportSheet.open : undefined} />
      <AddToMealPlanSheet recipeId={id} serverKey={server.key} isOpen={planSheet.isOpen} onOpenChange={planSheet.setOpen} />
      <ReportSheet targetId={id} title={recipe.title} ownerName={remote.ownerName} server={server} isOpen={reportSheet.isOpen} onOpenChange={reportSheet.setOpen} />
    </RecipePageContext>
  );
};
