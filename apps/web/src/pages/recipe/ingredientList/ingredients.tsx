import type { FC } from "react";
import { Label, NumberField } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { DecimalInput } from "../../../components/decimalInput/decimalInput";
import { useRecipePage } from "../../../contexts/recipePageContext";
import { NUMBER_FIELD_FORMAT } from "../../../utils/numberUtils";
import {
  multiplierToServings,
  servingsToMultiplier,
} from "../../../utils/recipeUtils/ingredientAmount";
import { IngredientList } from "./ingredientList";

export const Ingredients: FC = () => {
  const { t } = useTranslation("recipe");
  const { recipe, progress } = useRecipePage();
  const { amountMultiplier, setAmountMultiplier } = progress;
  const { amountsTo, ingredientCategories } = recipe;

  const handleChange = (value: number) => {
    const multiplier = servingsToMultiplier(value, amountsTo.amount);
    if (multiplier !== undefined) setAmountMultiplier(multiplier);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <span>
          <span className="font-semibold">{t("ingredients.servings")}</span>
          {amountsTo.unit && <span className="hint"> · {amountsTo.unit}</span>}
        </span>
        <NumberField
          formatOptions={NUMBER_FIELD_FORMAT}
          minValue={1}
          value={multiplierToServings(amountMultiplier, amountsTo.amount)}
          onChange={handleChange}
        >
          <Label className="sr-only">{t("ingredients.servings")}</Label>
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
    </div>
  );
};
