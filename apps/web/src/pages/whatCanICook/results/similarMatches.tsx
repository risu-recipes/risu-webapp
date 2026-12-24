import type { SimilarMatch } from "@risu/shared/cook";
import type { FoodNameEntry } from "@risu/shared/foods/foodApi";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { useCategories } from "@/hooks/useCategories";
import { foodInText, foodsOf } from "@/utils/foods/foodText";
import { commaList } from "@/utils/lists";
import { ResultRow } from "./resultRow";

interface SimilarMatchesProps {
  matches: SimilarMatch[];
  foodsById: ReadonlyMap<string, FoodNameEntry>;
}

/** The recipes like the picked ones, most similar first, with the foods they share */
export const SimilarMatches: FC<SimilarMatchesProps> = ({ matches, foodsById }) => {
  const { t, i18n } = useTranslation("find");
  const categories = useCategories();
  const shares = (match: SimilarMatch) => {
    const names = foodsOf(foodsById, match.shares).map((food) => foodInText(food, i18n.language));
    return names.length > 0 ? t("results.shares", { foods: commaList(names) }) : t("results.sameKind");
  };
  return (
    <ul aria-label={t("results.similar")}>
      {matches.map((match) => (
        <ResultRow key={match.recipe.id} recipe={match.recipe} categories={categories} to={`/recipe/${match.recipe.id}`}>
          <span className="find-status"><span className="truncate">{shares(match)}</span></span>
        </ResultRow>
      ))}
    </ul>
  );
};
