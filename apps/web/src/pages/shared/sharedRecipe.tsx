import type { FC } from "react";
import { Chip } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router";
import { ErrorState } from "../../components/errorState/errorState";
import { LoadingScreen } from "../../components/loadingScreen/loadingScreen";
import { RecipePhoto } from "../../components/recipePhoto/recipePhoto";
import { RecipePageContext } from "../../contexts/recipePageContext";
import { useStepProgress } from "../../hooks/useStepProgress";
import { RecipeSections } from "../recipe/recipeSections/recipeSections";
import { RecipeSources } from "../recipe/recipeSources/recipeSources";
import { RecipeStats } from "../recipe/recipeStats/recipeStats";
import { LinkGone } from "./linkGone";
import { useSharedRecipe } from "./useSharedRecipe";

/** `/s/:token`: a recipe someone shared with a link, readable without an account. */
export const SharedRecipe: FC = () => {
  const { t } = useTranslation("sharing");
  const { token = "" } = useParams();
  const { recipe, shared, isLoading, error, retry } = useSharedRecipe(token);
  const progress = useStepProgress(`shared:${token}`);

  if (isLoading) return <LoadingScreen />;
  if (error === "gone") return <LinkGone />;
  if (error || !recipe || !shared) return <ErrorState onRetry={retry} />;

  return (
    <RecipePageContext value={{ recipe, progress, stepPictureUrls: shared.stepPictureUrls }}>
      <div className="flex flex-1 flex-col">
        <div className="relative">
          <RecipePhoto recipe={recipe} src={shared.coverUrl} size="full" loading="eager" className="h-64 w-full lg:h-80 lg:rounded-card" iconClassName="size-14" />
          <Chip variant="secondary" className="absolute start-4 top-3.5">{t("shared.by", { name: shared.owner.displayName })}</Chip>
        </div>
        <div className="bg-background relative -mt-6 flex flex-1 flex-col gap-5 rounded-t-card px-5 pt-4 pb-6 lg:mt-0 lg:pt-6">
          <div className="flex flex-col gap-3.5">
            <h1 className="hero-title">{recipe.title}</h1>
            {recipe.description && <p className="hint">{recipe.description}</p>}
            <RecipeSources sources={recipe.sources} />
            <RecipeStats recipe={recipe} isOwner={false} />
          </div>
          <RecipeSections />
        </div>
      </div>
    </RecipePageContext>
  );
};
