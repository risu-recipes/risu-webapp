import type { CookingHistoryEntry, CookingScope } from "@risu/shared/recipe";
import type { FC } from "react";
import { isCommunityRecipe } from "@risu/shared/community";
import { centredPosition } from "@risu/shared/image";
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

const rowClass = "flex min-h-14 w-full items-center gap-3 px-3 py-2";

/** Shows who cooked it (household view) or whose recipe it is (just me). Without a link when the recipe is gone */
export const CookingRow: FC<CookingRowProps> = ({ entry, scope }) => {
  const { t } = useTranslation("settings");
  const categories = useCategories();
  const { id, title, recipe, cook } = entry;
  const origin =
    recipe === null
      ? null
      : isCommunityRecipe(recipe)
        ? <ServerName server={recipe.server} />
        : recipe.owner.id === cook.userId
          ? null
          : t("cookingHistory.recipeBy", { name: ownerName(recipe.owner.id, recipe.owner.displayName) });
  const meta = scope === "household" ? (cook.own ? t("cookingHistory.cookedByYou") : t("cookingHistory.cookedBy", { name: cook.name })) : origin;
  const photo = recipe ? { ...discoverRecipePhoto(recipe), categories: withCategories(categories)(recipe).categories } : { recipe: { id, title, hasCover: false, coverPosition: centredPosition, imageVersion: 0 } };
  const content = (
    <>
      <RecipePhoto {...photo} className="size-11 shrink-0 rounded-control" iconClassName="size-5" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="row-title truncate">{title}</span>
        {meta && <span className="hint truncate">{meta}</span>}
      </span>
    </>
  );
  return (
    <li className="list-row">
      {recipe ? <Link to={discoverRecipePath(recipe)} className={rowClass}>{content}</Link> : <div className={rowClass}>{content}</div>}
    </li>
  );
};
