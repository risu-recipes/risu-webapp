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
  /** Others can see the collection, though not a private recipe in it */
  isShared: boolean;
  /** In edit mode: the drag handle and the button at the end; the recipe does not open then */
  edit?: { handle: ReactNode; end: ReactNode };
  /** While recipes are selected: a tap selects the recipe instead of opening it */
  check?: SelectCheckState;
}

/** The content of a recipe's row in a collection (inside its `li`): photo, title, who it is by and its rating, or that only the viewer sees it. */
export const CollectionRecipeRow: FC<CollectionRecipeRowProps> = ({ recipe, categories, viewerId, isShared, edit, check }) => {
  const { t } = useTranslation(["community", "common"]);
  const rating = communityRating(recipe.community);
  const isOwn = recipe.owner.id === viewerId;
  const photo = <RecipePhoto recipe={recipe} categories={withCategories(categories)(recipe).categories} className="size-12 shrink-0 rounded-control" iconClassName="size-5" />;
  const facts = (
    <span className="text-muted flex items-center gap-1 text-xs">
      <span className={isOwn ? "shrink-0" : "truncate"}>{isOwn ? t("community:collection.byYouShort") : t("community:card.by", { name: ownerName(recipe.owner.id, recipe.owner.displayName) })}</span>
      {rating && <span className="text-accent-ink">· {rating.stars}</span>}
      {isOwn && recipe.visibility !== "public" && (
        <>
          <VisibilityBadge visibility={recipe.visibility} />
          {isShared && recipe.visibility === "private" && <span className="truncate">{t("community:collection.privateHere")}</span>}
        </>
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
  const content = (
    <>
      {photo}
      <div className="min-w-0 flex-1">
        <p className="row-title truncate">{recipe.title}</p>
        {facts}
      </div>
    </>
  );
  if (edit) {
    return (
      <>
        {edit.handle}
        {content}
        {edit.end}
      </>
    );
  }
  return (
    <Link to={`/recipe/${recipe.id}`} className="flex min-w-0 flex-1 items-center gap-3 p-3" data-select-id={recipe.id}>
      {content}
    </Link>
  );
};
