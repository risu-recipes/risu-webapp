import type { FC, KeyboardEvent, ReactNode } from "react";
import type { Ingredient } from "../../../models/recipe";
import { Input, NumberField, TextField } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { DecimalInput } from "../../../components/decimalInput/decimalInput";
import { NUMBER_FIELD_FORMAT } from "../../../utils/numberUtils";
import { ingredientScales } from "../../../utils/recipeUtils/ingredientAmount";
import { RowMenu } from "../rowMenu/rowMenu";
import { numberOrZero } from "../utils/editorInput";
import { UNIT_LIST_ID } from "./unitSuggestions";

interface IngredientRowProps {
  ingredient: Ingredient;
  /** The drag handle that moves the row */
  handle: ReactNode;
  index: number;
  count: number;
  onChange: (ingredient: Ingredient) => void;
  onMove: (up: boolean) => void;
  onRemove: () => void;
  onEnter: (e: KeyboardEvent) => void;
}

export const IngredientRow: FC<IngredientRowProps> = ({
  ingredient,
  handle,
  index,
  count,
  onChange,
  onMove,
  onRemove,
  onEnter,
}) => {
  const { t } = useTranslation("editor");
  const scales = ingredientScales(ingredient);
  // The field shows once the ingredient has a description, even an empty one just added
  const hasDescription = ingredient.info !== undefined;
  const toggleDescription = () => {
    if (hasDescription) onChange(withoutDescription(ingredient));
    else onChange({ ...ingredient, info: "" });
  };
  return (
    <div className="flex items-start gap-1">
      {handle}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="ingredient-row">
          <NumberField
            formatOptions={NUMBER_FIELD_FORMAT}
            aria-label={t("ingredients.amount")}
            minValue={0}
            className="ingredient-row__amount"
            value={ingredient.amount}
            onChange={(amount) =>
              onChange({ ...ingredient, amount: numberOrZero(amount) })}
          >
            <NumberField.Group>
              <DecimalInput onKeyDown={onEnter} />
            </NumberField.Group>
          </NumberField>
          <TextField
            aria-label={t("ingredients.unit")}
            className="ingredient-row__unit"
            value={ingredient.unit}
            onChange={(unit) => onChange({ ...ingredient, unit })}
          >
            <Input list={UNIT_LIST_ID} placeholder={t("ingredients.unitPlaceholder")} onKeyDown={onEnter} />
          </TextField>
          <TextField
            isRequired
            aria-label={t("ingredients.ingredient")}
            className="ingredient-row__name"
            value={ingredient.name}
            onChange={(name) => onChange({ ...ingredient, name })}
          >
            <Input placeholder={t("ingredients.ingredient")} onKeyDown={onEnter} />
          </TextField>
          <div className="ingredient-row__menu">
            <RowMenu
              index={index}
              count={count}
              onMove={onMove}
              onRemove={onRemove}
              scales={{
                isOn: scales,
                onToggle: () => onChange({ ...ingredient, scales: !scales }),
              }}
              description={{ hasOne: hasDescription, onToggle: toggleDescription }}
            />
          </div>
        </div>
        {hasDescription && (
          <TextField
            aria-label={ingredient.name
              ? t("ingredients.descriptionOf", { name: ingredient.name })
              : t("ingredients.descriptionOfUnnamed")}
            className="ingredient-description"
            value={ingredient.info}
            onChange={(info) => onChange({ ...ingredient, info })}
          >
            <Input placeholder={t("ingredients.descriptionPlaceholder")} onKeyDown={onEnter} />
          </TextField>
        )}
      </div>
    </div>
  );
};

/** The ingredient without its `info` field. */
function withoutDescription({ info: _info, ...rest }: Ingredient): Ingredient {
  return rest;
}
