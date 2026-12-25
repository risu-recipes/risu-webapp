import type { FC } from "react";
import { Button, Chip } from "@heroui/react";
import { ChevronLeft, Play } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useParams, useSearchParams } from "react-router";
import { VisitorLoginTile } from "@/components/auth/visitorLoginTile/visitorLoginTile";
import { ActionFooter } from "@/components/layouts/actionFooter/actionFooter";
import { RecipeLoading } from "@/components/loading/recipeLoading";
import { RecipePhoto } from "@/components/recipe/recipePhoto/recipePhoto";
import { ErrorState } from "@/components/states/errorState/errorState";
import { useAuth } from "@/contexts/authContext";
import { RecipePageContext } from "@/contexts/recipePageContext";
import { useBack } from "@/hooks/useBack";
import { useStepProgress } from "@/hooks/useStepProgress";
import { PrintButton } from "../recipe/print/printButton";
import { PrintRecipe } from "../recipe/print/printRecipe";
import { RecipeFacts } from "../recipe/recipeFacts/recipeFacts";
import { RecipeSections } from "../recipe/recipeSections/recipeSections";
import { RecipeSources } from "../recipe/recipeSources/recipeSources";
import { parseRecipeTab } from "../recipe/recipeTab";
import { useStartCooking } from "../recipe/useStartCooking";
import { LinkGone } from "./linkGone";
import { useSharedRecipe } from "./useSharedRecipe";

/** `/s/:token`: a recipe someone shared with a link, readable without an account. */
export const SharedRecipe: FC = () => {
  const { t } = useTranslation(["sharing", "common", "recipe"]);
  const { token = "" } = useParams();
  const back = useBack("/");
  const startCooking = useStartCooking(`/s/${token}/cook`);
  const [searchParams] = useSearchParams();
  const tab = parseRecipeTab(searchParams.get("tab"));
  const { user, isLoading: isAuthLoading } = useAuth();
  const { recipe, shared, isLoading, error, retry } = useSharedRecipe(token);
  const progress = useStepProgress(`shared:${token}`);

  if (isLoading) return <RecipeLoading />;
  if (error === "gone") return <LinkGone />;
  if (error || !recipe || !shared) return <ErrorState onRetry={retry} />;

  return (
    <RecipePageContext value={{ recipe, progress, stepPictureUrls: shared.stepPictureUrls }}>
      <div className="flex flex-1 flex-col">
        <div className="relative lg:mt-4">
          <RecipePhoto recipe={recipe} src={shared.coverUrl} size="full" loading="eager" className="h-64 w-full lg:h-80 lg:rounded-card" iconClassName="size-14" />
          <div className="absolute inset-x-4 top-3.5 flex items-center gap-2">
            {user && (
              <Button isIconOnly variant="secondary" aria-label={t("common:actions.back")} onPress={back}>
                <ChevronLeft />
              </Button>
            )}
            <Chip variant="secondary">{t("shared.by", { name: shared.owner.displayName })}</Chip>
            <div className="ms-auto">
              <PrintButton />
            </div>
          </div>
        </div>
        <div className="bg-background relative -mt-6 flex flex-1 flex-col gap-5 rounded-t-card px-5 pt-4 pb-6 lg:mt-0 lg:pt-6">
          <div className="flex flex-col gap-3">
            <h1 className="hero-title">{recipe.title}</h1>
            <RecipeFacts recipe={recipe} isOwner={false} />
            {recipe.description && <p className="hint">{recipe.description}</p>}
            <RecipeSources sources={recipe.sources} />
            {!user && !isAuthLoading && <VisitorLoginTile />}
          </div>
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
    </RecipePageContext>
  );
};
