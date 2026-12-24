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
  /** Enter in the unit of a line that has a name: on to the next one */
  onNext: () => void;
  /** The focus went elsewhere */
  onLeave: () => void;
}

/**
 * The line an ingredient is typed in: name, amount and unit. Enter goes from field to field and from the unit on to the
 * next line, so a phone without a Tab key types a whole recipe. Without a name it goes back to the name. The line stays
 * the same element from line to line, so the next one keeps the phone keyboard open.
 */
export const IngredientLine: FC<IngredientLineProps> = ({ ref, ingredient, onChange, onNext, onLeave }) => {
  const { t } = useTranslation("editor");
  const { foods } = useFoods();
  const link = useFoodLink(ingredient);
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  // The food sheet takes the focus for a moment; the line is still being typed
  const leaveIfClosed = useLeave(ref, () => !isSheetOpen && onLeave());

  const focusField = (field: "name" | "amount" | "unit") => {
    const input = ref.current?.querySelector<HTMLInputElement>(`.ingredient-line__${field} input`);
    input?.focus();
    input?.select();
  };
  /** Enter does `next`, unless the name is still missing */
  const onEnter = (next: () => void) => (e: KeyboardEvent) => {
    if (!isPlainEnter(e)) return;
    e.preventDefault();
    if (ingredient.name.trim()) next();
    else focusField("name");
  };

  return (
    <div ref={ref} role="group" aria-label={t("ingredients.newLine")} className="ingredient-line" onBlur={leaveIfClosed}>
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
        onEnter={onEnter(() => focusField("amount"))}
      />
      <NumberField
        formatOptions={NUMBER_FIELD_FORMAT}
        aria-label={t("ingredients.amount")}
        className="ingredient-line__amount"
        minValue={0}
        value={ingredient.amount}
        onChange={(amount) => onChange({ ...ingredient, amount: numberOrZero(amount) })}
      >
        <NumberField.Group>
          <DecimalInput enterKeyHint="next" onKeyDown={onEnter(() => focusField("unit"))} />
        </NumberField.Group>
      </NumberField>
      <UnitInput
        label={t("ingredients.unit")}
        value={ingredient.unit}
        onChange={(unit) => onChange({ ...ingredient, unit })}
        placeholder={t("ingredients.unitPlaceholder")}
        className="ingredient-line__unit"
        onEnter={onEnter(() => {
          // Left before the line is blank again: a focused unit field that gets emptied opens its list
          focusField("name");
          onNext();
        })}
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
