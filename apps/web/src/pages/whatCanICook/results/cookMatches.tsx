import type { CookMatch, CookResults } from "@risu/shared/cook";
import type { FoodNameEntry } from "@risu/shared/foods/foodApi";
import type { FC } from "react";
import { maxMissing } from "@risu/shared/cook";
import { Check, Plus } from "lucide-react";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { useCategories } from "@/hooks/useCategories";
import { foodInText, foodsOf } from "@/utils/foods/foodText";
import { commaList } from "@/utils/lists";
import { haveRecipePath } from "@/utils/whatCanICook/findParams";
import { ResultRow } from "./resultRow";

interface CookMatchesProps {
  results: CookResults;
  foodsById: ReadonlyMap<string, FoodNameEntry>;
  /** The picked foods, kept in the links so a recipe shows what you have of it */
  have: readonly string[];
}

/** How many missing foods a row names; the others are counted. A row that misses this much takes more than one line where it has to */
const missingNamed = 3;

/** The recipes for the picked foods in one list: ready to cook first, then what misses one food, then two; or the closest when there are none of these */
export const CookMatches: FC<CookMatchesProps> = ({ results, foodsById, have }) => {
  const { t, i18n } = useTranslation("find");
  const categories = useCategories();
  const id = useId();
  const groups = [
    { key: "ready", heading: t("results.ready"), matches: results.ready },
    { key: "almost", heading: t("results.almost"), matches: [...results.almost, ...results.twoMissing] },
    { key: "closest", heading: t("results.closest"), matches: results.closest },
  ].filter((group) => group.matches.length > 0);
  const missingText = (missing: string[]) => {
    const names = foodsOf(foodsById, missing).map((food) => foodInText(food, i18n.language));
    const foods = commaList(names.slice(0, missingNamed));
    return names.length > missingNamed ? t("results.missingMore", { foods, count: names.length - missingNamed }) : t("results.missing", { foods });
  };
  const status = ({ missing }: CookMatch) =>
    missing.length === 0
      ? <span className="find-status" data-status="ready"><Check aria-hidden />{t("results.everything")}</span>
      : (
          <span className="find-status" data-status="missing" data-wraps={missing.length > maxMissing}>
            <Plus aria-hidden />
            <span className={missing.length > maxMissing ? "min-w-0 text-pretty" : "truncate"}>{missingText(missing)}</span>
          </span>
        );
  return groups.map(({ key, heading, matches }) => (
    <section key={key} className="flex flex-col gap-1">
      <h2 id={`${id}-${key}`} className="section-label">{heading}</h2>
      <ul aria-labelledby={`${id}-${key}`}>
        {matches.map((match) => (
          <ResultRow key={match.recipe.id} recipe={match.recipe} categories={categories} to={haveRecipePath(match.recipe.id, have)}>
            {status(match)}
          </ResultRow>
        ))}
      </ul>
    </section>
  ));
};
