import type { CookingHistoryEntry, CookingScope } from "@risu/shared/recipe";
import type { FC } from "react";
import { isCommunityRecipe } from "@risu/shared/community";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { ServerName } from "@/components/badges/serverName/serverName";
import { RecipePhoto } from "@/components/recipe/recipePhoto/recipePhoto";
import { useCategories } from "@/hooks/useCategories";
import { ownerName } from "@/utils/ownerName";
import { discoverRecipePath, discoverRecipePhoto } from "@/utils/recipeUtils/discoverRecipe";
import { withCategories } from "@/utils/recipeUtils/recipeCategories";

interface CookingRowProps {
  entry: CookingHistoryEntry;
  scope: CookingScope;
}

/** Shows who cooked it (household view) or whose recipe it is (just me) */
export const CookingRow: FC<CookingRowProps> = ({ entry, scope }) => {
  const { t } = useTranslation("settings");
  const categories = useCategories();
  const { recipe, cook } = entry;
  const meta =
    scope === "household"
      ? cook.own
        ? t("cookingHistory.cookedByYou")
        : t("cookingHistory.cookedBy", { name: cook.name })
      : isCommunityRecipe(recipe)
        ? <ServerName server={recipe.server} />
        : recipe.owner.id === cook.userId
          ? null
          : t("cookingHistory.recipeBy", { name: ownerName(recipe.owner.id, recipe.owner.displayName) });
  return (
    <li className="list-row">
      <Link to={discoverRecipePath(recipe)} className="flex min-h-14 w-full items-center gap-3 px-3 py-2">
        <RecipePhoto {...discoverRecipePhoto(recipe)} categories={withCategories(categories)(recipe).categories} className="size-11 shrink-0 rounded-control" iconClassName="size-5" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="row-title truncate">{recipe.title}</span>
          {meta && <span className="hint truncate">{meta}</span>}
        </span>
      </Link>
    </li>
  );
};
