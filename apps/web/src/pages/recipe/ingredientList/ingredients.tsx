import type { FC } from "react";
import { Label, NumberField } from "@heroui/react";
import { isServingsUnit } from "@risu/shared/recipe";
import { useTranslation } from "react-i18next";
import { DecimalInput } from "../../../components/decimalInput/decimalInput";
import { useRecipePage } from "../../../contexts/recipePageContext";
import { NUMBER_FIELD_FORMAT } from "../../../utils/numberUtils";
import {
  multiplierToServings,
  scalingOf,
  servingsToMultiplier,
} from "../../../utils/recipeUtils/ingredientAmount";
import { RecipeNutrition } from "../nutrition/recipeNutrition";
import { IngredientList } from "./ingredientList";

export const Ingredients: FC = () => {
  const { t } = useTranslation("recipe");
  const { recipe, progress } = useRecipePage();
  const { amountMultiplier, setAmountMultiplier } = progress;
  const { amountsTo, ingredientCategories } = recipe;

  const { base, isFactor, minValue, step } = scalingOf(amountsTo);

  const handleChange = (value: number) => {
    const multiplier = servingsToMultiplier(value, base);
    if (multiplier !== undefined) setAmountMultiplier(multiplier);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <span>
          <span className="font-semibold">{isFactor ? t("ingredients.factor") : t("ingredients.servings")}</span>
          {!isFactor && amountsTo.unit && !isServingsUnit(amountsTo.unit) && <span className="hint"> · {amountsTo.unit}</span>}
        </span>
        {isFactor && <span className="hint ms-auto me-2" aria-hidden="true">×</span>}
        <NumberField
          formatOptions={NUMBER_FIELD_FORMAT}
          minValue={minValue}
          step={step}
          value={multiplierToServings(amountMultiplier, base)}
          onChange={handleChange}
        >
          <Label className="sr-only">{isFactor ? t("ingredients.factor") : t("ingredients.servings")}</Label>
          <NumberField.Group>
            <NumberField.DecrementButton />
            <DecimalInput className="w-16 text-center font-bold" />
            <NumberField.IncrementButton />
          </NumberField.Group>
        </NumberField>
      </div>
      {ingredientCategories.map((category) => (
        <IngredientList
          // Groups have no id, and unnamed groups share the name "": the first ingredient's id tells them apart
          key={category.ingredients[0]?.id ?? `empty-${category.name}`}
          title={ingredientCategories.length > 1 ? category.name : undefined}
          ingredients={category.ingredients}
        />
      ))}
      <RecipeNutrition />
    </div>
  );
};
