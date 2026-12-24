import type { Category } from "@risu/shared/category";
import type { RecipeSummary } from "@risu/shared/recipe";
import type { FC, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { RecipePhoto } from "../../../components/recipePhoto/recipePhoto";
import { RecipeRowLink, recipeRowPhoto } from "../../../components/recipeRow/recipeRowLink";
import { useAuth } from "../../../contexts/authContext";
import { ownerName } from "../../../utils/ownerName";
import { withCategories } from "../../../utils/recipeUtils/recipeCategories";
import { formatRecipeMeta } from "../../../utils/recipeUtils/recipeLabels";

interface ResultRowProps {
  recipe: RecipeSummary;
  categories: Category[];
  to: string;
  /** The last line: what is missing, or what it shares */
  children: ReactNode;
}

/** A recipe of the results: picture, title, "25 min · Medium · by Leo" and a line of its own */
export const ResultRow: FC<ResultRowProps> = ({ recipe, categories, to, children }) => {
  const { t } = useTranslation("home");
  const { user } = useAuth();
  const { total, level } = formatRecipeMeta(recipe);
  const by = recipe.owner.id !== user?.id && t("recipeCard.by", { name: ownerName(recipe.owner.id, recipe.owner.displayName) });
  const meta = [total, level, by].filter(Boolean).join(" · ");
  return (
    <li className="list-row">
      <RecipeRowLink to={to} photo={<RecipePhoto recipe={recipe} categories={withCategories(categories)(recipe).categories} {...recipeRowPhoto} />}>
        <span className="row-title truncate">{recipe.title}</span>
        {meta && <span className="hint truncate">{meta}</span>}
        {children}
      </RecipeRowLink>
    </li>
  );
};
