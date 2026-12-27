import type { ReactNode } from "react";
import type { RecipeProblem } from "../utils/validateRecipe";
import type { Ingredient } from "@/models/recipe";
import { Button } from "@heroui/react";
import { memo, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { formatNumber } from "@/utils/numberUtils";
import { problemText } from "../utils/problemText";
import { linkedFoodOf, linkOf } from "./foods/editorFoods";
import { useFoods } from "./foods/foodsContext";

interface IngredientRowProps {
  ingredient: Ingredient;
  handle: ReactNode;
  problem?: RecipeProblem;
  /** Same function for every row, so others skip rendering */
  onOpen: (id: string) => void;
}

export const IngredientRow = memo(({ ingredient, handle, problem, onOpen }: IngredientRowProps) => {
  const { t } = useTranslation(["editor", "common"]);
  const { foods, language } = useFoods();
  const { id, name, amount, unit, info, food } = ingredient;
  // Until the list loads every name counts as linked
  const isUnlinked = useMemo(() => foods !== null && linkedFoodOf(linkOf(foods, { name, amount, unit, food }, language)) === null, [foods, name, amount, unit, food, language]);
  // Same decimals as the amount field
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
