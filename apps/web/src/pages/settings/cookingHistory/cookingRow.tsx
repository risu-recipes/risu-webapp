import type { CookingHistoryEntry, CookingScope } from "@risu/shared/recipe";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { RecipePhoto } from "@/components/recipe/recipePhoto/recipePhoto";
import { useCategories } from "@/hooks/useCategories";
import { ownerName } from "@/utils/ownerName";
import { withCategories } from "@/utils/recipeUtils/recipeCategories";

interface CookingRowProps {
  entry: CookingHistoryEntry;
  scope: CookingScope;
}

/** One meal: the recipe's picture and title, and who cooked it (household view) or whose recipe it is (just me). Leads to the recipe. */
export const CookingRow: FC<CookingRowProps> = ({ entry, scope }) => {
  const { t } = useTranslation("settings");
  const categories = useCategories();
  const { recipe, cook } = entry;
  const meta =
    scope === "household"
      ? cook.own
        ? t("cookingHistory.cookedByYou")
        : t("cookingHistory.cookedBy", { name: cook.name })
      : recipe.owner.id === cook.userId
        ? null
        : t("cookingHistory.recipeBy", { name: ownerName(recipe.owner.id, recipe.owner.displayName) });
  return (
    <li className="list-row">
      <Link to={`/recipe/${recipe.id}`} className="flex min-h-14 w-full items-center gap-3 px-3 py-2">
        <RecipePhoto recipe={recipe} categories={withCategories(categories)(recipe).categories} className="size-11 shrink-0 rounded-control" iconClassName="size-5" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="row-title truncate">{recipe.title}</span>
          {meta && <span className="hint truncate">{meta}</span>}
        </span>
      </Link>
    </li>
  );
};
