import type { Category } from "@risu/shared/category";
import type { RecipeSummary } from "@risu/shared/recipe";
import type { FC, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { RecipePhoto } from "../../../components/recipePhoto/recipePhoto";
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
      <Link to={to} className="flex w-full min-w-0 items-center gap-3 py-2">
        <RecipePhoto recipe={recipe} categories={withCategories(categories)(recipe).categories} className="size-16 shrink-0 rounded-control" iconClassName="size-6" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="row-title truncate">{recipe.title}</span>
          {meta && <span className="hint truncate">{meta}</span>}
          {children}
        </span>
      </Link>
    </li>
  );
};
