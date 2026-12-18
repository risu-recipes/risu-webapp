import type { RecipeSummary } from "@risu/shared/recipe";
import type { FC, ReactNode } from "react";
import type { RecipeCategory } from "../../../models/recipe";
import { Lock } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { RecipePhoto } from "../../../components/recipePhoto/recipePhoto";
import { communityRating } from "../../../utils/discover/communityRating";
import { ownerName } from "../../../utils/ownerName";
import { withCategories } from "../../../utils/recipeUtils/recipeCategories";

interface CollectionRecipeRowProps {
  recipe: RecipeSummary;
  categories: RecipeCategory[];
  viewerId?: string;
  /** The row's menu, for the owner of the collection */
  menu?: ReactNode;
}

/** A recipe of a collection: photo, title, who it is by and its rating, or that only the viewer sees it. */
export const CollectionRecipeRow: FC<CollectionRecipeRowProps> = ({ recipe, categories, viewerId, menu }) => {
  const { t } = useTranslation(["community", "common"]);
  const rating = communityRating(recipe.community);
  const isOwn = recipe.owner.id === viewerId;
  return (
    <li className="flex items-center gap-3 p-3">
      <Link to={`/recipe/${recipe.id}`} className="flex min-w-0 flex-1 items-center gap-3">
        <RecipePhoto recipe={recipe} categories={withCategories(recipe, categories).categories} className="size-12 shrink-0 rounded-control" iconClassName="size-5" />
        <div className="min-w-0">
          <p className="row-title truncate">{recipe.title}</p>
          <p className="text-muted flex items-center gap-1 text-xs">
            <span className="truncate">{isOwn ? t("community:collection.byYouShort") : t("community:card.by", { name: ownerName(recipe.owner.id, recipe.owner.displayName) })}</span>
            {rating && <span className="text-accent-ink">· {rating.stars}</span>}
            {isOwn && recipe.visibility !== "public" && (
              <span className="meta-badge"><Lock aria-hidden />{t(`common:visibility.${recipe.visibility}`)}</span>
            )}
          </p>
        </div>
      </Link>
      {menu}
    </li>
  );
};
