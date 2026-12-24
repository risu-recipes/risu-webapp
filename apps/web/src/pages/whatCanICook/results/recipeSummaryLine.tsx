import type { RecipeSummary } from "@risu/shared/recipe";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { RecipePhoto } from "../../../components/recipePhoto/recipePhoto";
import { useCategories } from "../../../hooks/useCategories";
import { withCategories } from "../../../utils/recipeUtils/recipeCategories";

/** How many of the picked recipes show their picture */
const picturesShown = 2;

/** The picked recipes in one line: their pictures and "Like Miso ramen +1" */
export const RecipeSummaryLine: FC<{ picked: RecipeSummary[] }> = ({ picked }) => {
  const { t } = useTranslation("find");
  const categories = useCategories();
  const [first] = picked;
  return (
    <>
      {picked.length > 0 && (
        <span className="find-summary__photos" aria-hidden>
          {picked.slice(0, picturesShown).map(withCategories(categories)).map((recipe) => (
            <RecipePhoto key={recipe.id} recipe={recipe} categories={recipe.categories} className="size-8 rounded-control" iconClassName="size-4" />
          ))}
        </span>
      )}
      <span className="find-summary__text">
        {first && (picked.length > 1 ? t("results.likeMore", { title: first.title, count: picked.length - 1 }) : t("results.like", { title: first.title }))}
      </span>
    </>
  );
};
