import type { FC, KeyboardEvent, RefObject } from "react";
import type { Ingredient } from "../../../models/recipe";
import { NumberField } from "@heroui/react";
import { withFood } from "@risu/shared/foods/linkRules";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { DecimalInput } from "../../../components/decimalInput/decimalInput";
import { NUMBER_FIELD_FORMAT } from "../../../utils/numberUtils";
import { isPlainEnter, numberOrZero } from "../utils/editorInput";
import { useLeave } from "../utils/useLeave";
import { FoodNameField } from "./foods/foodNameField";
import { useFoods } from "./foods/foodsContext";
import { FoodSheet } from "./foods/foodSheet";
import { renameIngredient } from "./foods/renameIngredient";
import { useFoodLink } from "./foods/useFoodLink";
import { UnitInput } from "./unitInput";

interface IngredientLineProps {
  /** The line's element, for the group to put the focus in its first field */
  ref: RefObject<HTMLDivElement | null>;
  ingredient: Ingredient;
  onChange: (ingredient: Ingredient) => void;
  /** Enter in a line that has a name: on to the next one */
  onNext: () => void;
  /** The focus went elsewhere */
  onLeave: () => void;
}

/**
 * The line an ingredient is typed in: amount, unit and name. It stays the same element from line to line, so the next
 * line keeps the phone keyboard open. Without a name Enter goes to the name field.
 */
export const IngredientLine: FC<IngredientLineProps> = ({ ref, ingredient, onChange, onNext, onLeave }) => {
  const { t } = useTranslation("editor");
  const { foods } = useFoods();
  const link = useFoodLink(ingredient);
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  // The food sheet takes the focus for a moment; the line is still being typed
  const leaveIfClosed = useLeave(ref, () => !isSheetOpen && onLeave());

  const onEnter = (e: KeyboardEvent) => {
    if (!isPlainEnter(e)) return;
    e.preventDefault();
    if (ingredient.name.trim()) onNext();
    else ref.current?.querySelector<HTMLInputElement>(".food-name-field__input")?.focus();
  };

  return (
    <div ref={ref} role="group" aria-label={t("ingredients.newLine")} className="ingredient-line" onBlur={leaveIfClosed}>
      <NumberField
        formatOptions={NUMBER_FIELD_FORMAT}
        aria-label={t("ingredients.amount")}
        minValue={0}
        value={ingredient.amount}
        onChange={(amount) => onChange({ ...ingredient, amount: numberOrZero(amount) })}
      >
        <NumberField.Group>
          <DecimalInput onKeyDown={onEnter} />
        </NumberField.Group>
      </NumberField>
      <UnitInput
        label={t("ingredients.unit")}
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
        className="ingredient-line__name"
        onNameChange={(name) => onChange(renameIngredient(ingredient, name, foods))}
        onPick={(name, food) => {
          link.setPickedName(name);
          onChange(withFood({ ...ingredient, name }, food));
        }}
        onOpenSheet={() => setIsSheetOpen(true)}
        onEnter={onEnter}
      />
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
};
