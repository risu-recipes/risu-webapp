import type { ReactNode } from "react";
import type { Ingredient } from "../../../models/recipe";
import type { RecipeProblem } from "../utils/validateRecipe";
import { Button } from "@heroui/react";
import { memo, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { formatNumber } from "../../../utils/numberUtils";
import { problemText } from "../utils/problemText";
import { linkedFoodOf, linkOf } from "./foods/editorFoods";
import { useFoods } from "./foods/foodsContext";

interface IngredientRowProps {
  ingredient: Ingredient;
  /** The drag handle that moves the row */
  handle: ReactNode;
  /** What a refused save found wrong with this ingredient */
  problem?: RecipeProblem;
  /** The same function for every row, so the other rows skip rendering */
  onOpen: (id: string) => void;
}

/**
 * An ingredient as plain text: amount and unit as they were typed, the name (grey while it links to no food) and the
 * note under it. Tapping it opens the ingredient's sheet.
 */
export const IngredientRow = memo(({ ingredient, handle, problem, onOpen }: IngredientRowProps) => {
  const { t } = useTranslation(["editor", "common"]);
  const { foods, language } = useFoods();
  const { id, name, amount, unit, info, food } = ingredient;
  // Matched only when the line or the list changes; until the list is there every name counts as linked
  const isUnlinked = useMemo(() => foods !== null && linkedFoodOf(linkOf(foods, { name, amount, unit, food }, language)) === null, [foods, name, amount, unit, food, language]);
  // As many decimals as the amount's field takes
  const quantity = [amount > 0 && formatNumber(amount, 3), unit.trim()].filter(Boolean).join(" ");

  return (
    <div className="ingredient-row">
      {handle}
      <Button variant="ghost" className="ingredient-row__press" aria-haspopup="dialog" data-ingredient={id} onPress={() => onOpen(id)}>
        <span className="ingredient-row__amount" data-empty={quantity ? undefined : ""}>{quantity || t("common:toTaste")}</span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="ingredient-row__name" data-unlinked={isUnlinked || !name.trim() ? "" : undefined}>
            {name.trim() || t("ingredients.noName")}
            {isUnlinked && name.trim() && <span className="sr-only">{` (${t("ingredients.notLinked")})`}</span>}
          </span>
          {info?.trim() && <span className="hint">{info}</span>}
          {problem && <span className="ingredient-row__problem">{problemText(problem, t)}</span>}
        </span>
      </Button>
    </div>
  );
});
