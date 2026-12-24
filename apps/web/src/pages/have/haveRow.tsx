import type { Category } from "@risu/shared/category";
import type { CookMatch } from "@risu/shared/cook";
import type { FoodNameEntry } from "@risu/shared/foods/foodApi";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { RecipePhoto } from "../../components/recipePhoto/recipePhoto";
import { andList, commaList, foodInText, foodsOf } from "../../utils/foods/foodText";
import { withCategories } from "../../utils/recipeUtils/recipeCategories";
import { getTotalTime } from "../../utils/recipeUtils/recipeHelpers";
import { formatSetDuration } from "../../utils/recipeUtils/recipeLabels";
import { haveRecipePath } from "./haveParams";

interface HaveRowProps {
  match: CookMatch;
  foodsById: ReadonlyMap<string, FoodNameEntry>;
  categories: Category[];
  /** The chosen foods, kept in the link so the recipe shows what you have of it */
  have: readonly string[];
}

/** One recipe of the results: picture, title, time and the foods it uses, and what is missing in the warning tone */
export const HaveRow: FC<HaveRowProps> = ({ match, foodsById, categories, have }) => {
  const { t, i18n } = useTranslation("home");
  const { recipe } = match;
  const names = (ids: readonly string[]) => foodsOf(foodsById, ids).map((food) => foodInText(food, i18n.language));
  const uses = names(match.uses);
  const missing = names(match.missing);
  const meta = [formatSetDuration(getTotalTime(recipe)), uses.length > 0 ? t("have.uses", { foods: commaList(uses) }) : undefined].filter(Boolean).join(" · ");
  return (
    <li className="list-row">
      <Link to={haveRecipePath(recipe.id, have)} className="flex min-h-14 w-full items-center gap-3 px-3 py-2">
        <RecipePhoto recipe={recipe} categories={withCategories(categories)(recipe).categories} className="size-11 shrink-0 rounded-control" iconClassName="size-5" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="row-title truncate">{recipe.title}</span>
          {meta && <span className="hint truncate">{meta}</span>}
          {missing.length > 0 && <span className="have-missing truncate">{t("have.missing", { foods: andList(missing) })}</span>}
        </span>
      </Link>
    </li>
  );
};
