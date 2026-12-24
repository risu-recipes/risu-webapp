import type { RecipeSummary } from "@risu/shared/recipe";
import type { FC, ReactNode } from "react";
import type { SelectCheckState } from "@/components/lists/selection/selectCheck";
import type { RecipeCategory } from "@/models/recipe";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { VisibilityBadge } from "@/components/badges/visibilityBadge/visibilityBadge";
import { SelectCheck } from "@/components/lists/selection/selectCheck";
import { RecipePhoto } from "@/components/recipe/recipePhoto/recipePhoto";
import { ownerName } from "@/utils/ownerName";
import { communityRating } from "@/utils/recipeUtils/communityRating";
import { withCategories } from "@/utils/recipeUtils/recipeCategories";

interface CollectionRecipeRowProps {
  recipe: RecipeSummary;
  categories: RecipeCategory[];
  viewerId?: string;
  /** The drag handle, for the owner of the collection */
  handle?: ReactNode;
  /** The row's menu, for the owner of the collection */
  menu?: ReactNode;
  /** While recipes are selected: a tap selects the recipe instead of opening it, and there is no handle and no menu */
  check?: SelectCheckState;
}

/** The content of a recipe's row in a collection (inside its `li`): photo, title, who it is by and its rating, or that only the viewer sees it. */
export const CollectionRecipeRow: FC<CollectionRecipeRowProps> = ({ recipe, categories, viewerId, handle, menu, check }) => {
  const { t } = useTranslation(["community", "common"]);
  const rating = communityRating(recipe.community);
  const isOwn = recipe.owner.id === viewerId;
  const photo = <RecipePhoto recipe={recipe} categories={withCategories(categories)(recipe).categories} className="size-12 shrink-0 rounded-control" iconClassName="size-5" />;
  const facts = (
    <span className="text-muted flex items-center gap-1 text-xs">
      <span className="truncate">{isOwn ? t("community:collection.byYouShort") : t("community:card.by", { name: ownerName(recipe.owner.id, recipe.owner.displayName) })}</span>
      {rating && <span className="text-accent-ink">· {rating.stars}</span>}
      {isOwn && recipe.visibility !== "public" && (
        <VisibilityBadge visibility={recipe.visibility} />
      )}
    </span>
  );
  if (check) {
    return (
      <div className="flex min-w-0 flex-1" data-select-id={recipe.id}>
        <SelectCheck id={recipe.id} name={recipe.title} view="row" photo={photo} {...check}>
          <span className="row-title select-check__title truncate">{recipe.title}</span>
          {facts}
        </SelectCheck>
      </div>
    );
  }
  return (
    <>
      {handle}
      {/* Only this part can be held to select it: the handle is held to drag */}
      <Link to={`/recipe/${recipe.id}`} className="flex min-w-0 flex-1 items-center gap-3" data-select-id={recipe.id}>
        {photo}
        <div className="min-w-0">
          <p className="row-title truncate">{recipe.title}</p>
          {facts}
        </div>
      </Link>
      {menu}
    </>
  );
};
