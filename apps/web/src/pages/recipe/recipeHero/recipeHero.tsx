import type { FC, ReactNode } from "react";
import type { Recipe } from "@/models/recipe";
import { Button } from "@heroui/react";
import { ChevronLeft, Ellipsis, Pencil } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { RecipePhoto } from "@/components/recipe/recipePhoto/recipePhoto";
import { useAuth } from "@/contexts/authContext";
import { useBack } from "@/hooks/useBack";
import { canEditRecipe } from "@/utils/permissions";
import { PrintButton } from "../print/printButton";

interface RecipeHeroProps {
  recipe: Recipe;
  /** The picture of a recipe that is not read by its id (one of another server); null for none */
  coverUrl?: string | null;
  /** Opens the actions sheet; visitors have none and get a Print button instead. */
  onMore?: () => void;
  /** Buttons before the edit and more buttons, e.g. save. */
  actions?: ReactNode;
}

export const RecipeHero: FC<RecipeHeroProps> = ({ recipe, coverUrl, onMore, actions }) => {
  const { t } = useTranslation(["recipe", "common"]);
  const navigate = useNavigate();
  const { user } = useAuth();
  const canEdit = canEditRecipe(recipe, user);

  const handleBack = useBack("/");

  return (
    <div className="relative lg:mt-4">
      <RecipePhoto
        recipe={recipe}
        src={coverUrl}
        size="full"
        categories={recipe.categories}
        loading="eager"
        className="h-64 w-full lg:h-80 lg:rounded-card"
        iconClassName="size-14"
      />
      <div className="absolute inset-x-4 top-3.5 flex justify-between">
        <Button
          isIconOnly
          variant="secondary"
          aria-label={t("common:actions.back")}
          onPress={handleBack}
        >
          <ChevronLeft />
        </Button>
        <div className="flex">
          {actions}
          {canEdit && (
            <Button
              isIconOnly
              variant="secondary"
              aria-label={t("hero.edit")}
              onPress={() => navigate(`/edit/${recipe.id}`, { state: { fromRecipe: true } })}
            >
              <Pencil />
            </Button>
          )}
          {!onMore && <PrintButton />}
          {onMore && (
            <Button isIconOnly variant="secondary" aria-label={t("hero.more")} onPress={onMore}>
              <Ellipsis />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};
