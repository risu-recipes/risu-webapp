import type { FC } from "react";
import type { RecipeDraft } from "../../../models/recipe";
import type { RecipePatch } from "../recipeEditor/useRecipeEditor";
import { NumberField } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { DecimalInput } from "../../../components/decimalInput/decimalInput";
import { NUMBER_FIELD_FORMAT } from "../../../utils/numberUtils";
import { numberOrZero } from "../utils/editorInput";
import { UnitInput } from "./unitInput";

interface MakesFieldsProps {
  amountsTo: RecipeDraft["amountsTo"];
  onChange: (patch: RecipePatch) => void;
}

/** What the amounts are for: "Makes 4 servings" */
export const MakesFields: FC<MakesFieldsProps> = ({ amountsTo, onChange }) => {
  const { t } = useTranslation("editor");
  return (
    <div className="hint flex items-center gap-2">
      {t("ingredients.makes")}
      <NumberField
        formatOptions={NUMBER_FIELD_FORMAT}
        aria-label={t("ingredients.amountMade")}
        minValue={0}
        className="w-16"
        value={amountsTo.amount}
        onChange={(amount) => onChange((recipe) => ({ amountsTo: { ...recipe.amountsTo, amount: numberOrZero(amount) } }))}
      >
        <NumberField.Group>
          <DecimalInput />
        </NumberField.Group>
      </NumberField>
      <UnitInput
        label={t("ingredients.unitMade")}
        className="min-w-0 flex-1"
        value={amountsTo.unit}
        onChange={(unit) => onChange((recipe) => ({ amountsTo: { ...recipe.amountsTo, unit } }))}
        placeholder={t("ingredients.unitMadePlaceholder")}
      />
    </div>
  );
};
