import type { ReactNode } from "react";
import type { Ingredient } from "../../../models/recipe";
import type { RowEditing } from "../utils/useListEditing";
import { Input, NumberField, TextField } from "@heroui/react";
import { foodAfterRename, withFood } from "@risu/shared/foods/linkRules";
import { memo, useState } from "react";
import { useTranslation } from "react-i18next";
import { DecimalInput } from "../../../components/decimalInput/decimalInput";
import { NUMBER_FIELD_FORMAT } from "../../../utils/numberUtils";
import { ingredientScales } from "../../../utils/recipeUtils/ingredientAmount";
import { RowMenu } from "../rowMenu/rowMenu";
import { numberOrZero } from "../utils/editorInput";
import { rowHandlersAt } from "../utils/useListEditing";
import { foodLabel } from "./foods/editorFoods";
import { FoodNameField } from "./foods/foodNameField";
import { useFoods } from "./foods/foodsContext";
import { FoodSheet } from "./foods/foodSheet";
import { useFoodLink } from "./foods/useFoodLink";
import { UnitInput } from "./unitInput";

interface IngredientRowProps {
  ingredient: Ingredient;
  /** The drag handle that moves the row */
  handle: ReactNode;
  index: number;
  count: number;
  /** The list's handlers, the same for every row, so the other rows skip rendering */
  handlers: RowEditing<Ingredient>;
}

export const IngredientRow = memo(({ ingredient, handle, index, count, handlers }: IngredientRowProps) => {
  const { t } = useTranslation("editor");
  const { onChange, onMove, onRemove, onEnter } = rowHandlersAt(index, handlers);
  const scales = ingredientScales(ingredient);
  // The field shows once the ingredient has a description, even an empty one just added
  const hasDescription = ingredient.info !== undefined;
  const toggleDescription = () => {
    if (hasDescription) onChange(withoutDescription(ingredient));
    else onChange({ ...ingredient, info: "" });
  };
  const { foods, language } = useFoods();
  const link = useFoodLink(ingredient);
  const [isSheetOpen, setIsSheetOpen] = useState(false);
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
          <UnitInput
            label={t("ingredients.unit")}
            className="ingredient-row__unit"
            value={ingredient.unit}
            onChange={(unit) => onChange({ ...ingredient, unit })}
            placeholder={t("ingredients.unitPlaceholder")}
            onKeyDown={onEnter}
          />
          <FoodNameField
            ingredient={ingredient}
            link={link.shown}
            pickedName={link.pickedName}
            label={t("ingredients.ingredient")}
            placeholder={t("ingredients.ingredient")}
            className="ingredient-row__name"
            onNameChange={(name) =>
              onChange(withFood({ ...ingredient, name }, foodAfterRename(ingredient.food, ingredient.name, name, foods?.matcher ?? noMentions)))}
            onPick={(name, food) => {
              link.setPickedName(name);
              onChange(withFood({ ...ingredient, name }, food));
            }}
            onOpenSheet={() => setIsSheetOpen(true)}
            onEnter={onEnter}
          />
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
              food={{ label: t("food.menuItem", { label: foodLabel(link.now, language, t) }), onOpen: () => setIsSheetOpen(true) }}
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
      {isSheetOpen && (
        <FoodSheet
          ingredient={ingredient}
          link={link.now}
          onChoose={(food) => onChange(withFood(ingredient, food))}
          onClose={() => setIsSheetOpen(false)}
        />
      )}
    </div>
  );
});

/** Without the food list nothing counts as mentioned: a choice then stays only while the name grows */
const noMentions = { mentions: () => false };

/** The ingredient without its `info` field. */
function withoutDescription({ info: _info, ...rest }: Ingredient): Ingredient {
  return rest;
}
