import type { CommunityRecipe } from "@risu/shared/community";
import type { FC } from "react";
import type { Recipe } from "@/models/recipe";
import { Button, useOverlayState } from "@heroui/react";
import { isSourceKey } from "@risu/shared/source";
import { BookCheck, BookCopy, Play } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";
import { ReportSheet } from "@/components/dialogs/reportSheet/reportSheet";
import { ActionFooter } from "@/components/layouts/actionFooter/actionFooter";
import { RecipeLoading } from "@/components/loading/recipeLoading";
import { RecipePageContext } from "@/contexts/recipePageContext";
import { useCommunityCopy } from "@/hooks/useCommunityCopy";
import { useStepProgress } from "@/hooks/useStepProgress";
import { communityProgressKey, communityRecipePath } from "@/utils/recipeUtils/communityRecipe";
import { PrintRecipe } from "../recipe/print/printRecipe";
import { RecipeHero } from "../recipe/recipeHero/recipeHero";
import { RecipeSections } from "../recipe/recipeSections/recipeSections";
import { parseRecipeTab } from "../recipe/recipeTab";
import { useStartCooking } from "../recipe/useStartCooking";
import { CommunityRecipeActions } from "./communityRecipeActions";
import { CommunityRecipeError } from "./communityRecipeError";
import { CommunityRecipeInfo } from "./communityRecipeInfo";
import { useCommunityRecipe } from "./useCommunityRecipe";

const LoadedRecipe: FC<{ recipe: Recipe; remote: CommunityRecipe }> = ({ recipe, remote }) => {
  const { t } = useTranslation(["communities", "recipe"]);
  const { server, id } = remote;
  const startCooking = useStartCooking(`${communityRecipePath(server.key, id)}/cook`);
  const [searchParams] = useSearchParams();
  const tab = parseRecipeTab(searchParams.get("tab"));
  const progress = useStepProgress(communityProgressKey(server.key, id));
  const copy = useCommunityCopy(remote);
  const actionsSheet = useOverlayState();
  const reportSheet = useOverlayState();

  return (
    <RecipePageContext value={{ recipe, progress, stepPictureUrls: remote.stepPictureUrls }}>
      <div className="flex flex-1 flex-col">
        <RecipeHero
          recipe={recipe}
          coverUrl={remote.coverUrl}
          onMore={actionsSheet.open}
          actions={(
            <Button
              isIconOnly
              variant="secondary"
              aria-label={t(copy.hasCopy ? "copy.openLabel" : "copy.label", { title: recipe.title })}
              isPending={copy.isPending}
              onPress={() => (copy.hasCopy ? copy.open() : void copy.save())}
            >
              {copy.hasCopy ? <BookCheck className="text-accent-ink" /> : <BookCopy />}
            </Button>
          )}
        />
        <div className="bg-background relative -mt-6 flex flex-1 flex-col gap-5 rounded-t-card px-5 pt-4 pb-6 lg:mt-0 lg:pt-6">
          <CommunityRecipeInfo recipe={recipe} remote={remote} />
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
      <CommunityRecipeActions title={recipe.title} copy={copy} isOpen={actionsSheet.isOpen} onOpenChange={actionsSheet.setOpen} onReport={isSourceKey(server.key) ? undefined : reportSheet.open} />
      <ReportSheet targetId={id} title={recipe.title} ownerName={remote.ownerName} server={server} isOpen={reportSheet.isOpen} onOpenChange={reportSheet.setOpen} />
    </RecipePageContext>
  );
};

/** Text and pictures come through this server while it is open */
export const CommunityRecipeRoute: FC = () => {
  const { serverKey, remote, recipe, error, isLoading, retry } = useCommunityRecipe();
  if (isLoading) return <RecipeLoading />;
  if (!recipe || !remote) return <CommunityRecipeError error={error} serverKey={serverKey} onRetry={retry} />;
  return <LoadedRecipe key={`${serverKey}/${remote.id}`} recipe={recipe} remote={remote} />;
};
