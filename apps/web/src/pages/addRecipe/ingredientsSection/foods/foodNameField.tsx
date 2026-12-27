import type { FC, KeyboardEvent, ReactNode } from "react";
import type { FoodLink } from "./editorFoods";
import type { Ingredient } from "@/models/recipe";
import { ComboBox, FieldError, Label, ListBox } from "@heroui/react";
import { foodChoiceFor } from "@risu/shared/foods/linkRules";
import { foodNameIn, textAfterPick } from "@risu/shared/foods/search";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { FoodAvatar } from "@/components/recipe/foodAvatar/foodAvatar";
import { ComboInput } from "../comboInput";
import { useAfterPick } from "../useAfterPick";
import { foodLabel, linkedFoodOf, suggestionsFor } from "./editorFoods";
import { FoodPicture } from "./foodPicture";
import { useFoods } from "./foodsContext";

interface FoodNameFieldProps {
  ingredient: Ingredient;
  /** As the picture shows it (matched after a typing pause) */
  link: FoodLink;
  /** The name of the suggestion just picked. It gets no suggestions until it is typed on, so the list closes. */
  pickedName: string | null;
  label: string;
  /** Shows the label above the field; otherwise it only names the field for screen readers */
  isLabelShown?: boolean;
  placeholder?: string;
  className?: string;
  /** Also marks the field invalid */
  error?: string;
  /** The caller applies the link rules (a choice goes back to automatic once the name drops it) */
  onNameChange: (name: string) => void;
  onPick: (name: string, food: string | undefined) => void;
  /** After a tap or Enter pick: move the focus on */
  onPicked: () => void;
  /** Without it there is no picture */
  onOpenSheet?: () => void;
  /** Enter, unless the user arrowed into the suggestions to pick one */
  onEnter?: (e: KeyboardEvent) => void;
}

function highlighted(name: string, typed: string): ReactNode {
  const query = typed.trim().toLowerCase();
  const at = query ? name.toLowerCase().indexOf(query) : -1;
  if (at < 0) return name;
  return (
    <>
      {name.slice(0, at)}
      <strong>{name.slice(at, at + query.length)}</strong>
      {name.slice(at + query.length)}
    </>
  );
}

/** Searched and ordered here; the combo box must not filter */
const showAll = () => true;

/**
 * At most six suggestions, none auto-highlighted. Picking never removes text: it completes the word, or only
 * links if more was typed, then `onPicked`.
 */
export const FoodNameField: FC<FoodNameFieldProps> = ({ ingredient, link, pickedName, label, isLabelShown, placeholder, className, error, onNameChange, onPick, onPicked, onOpenSheet, onEnter }) => {
  const { t } = useTranslation("editor");
  const { foods, language } = useFoods();
  const { picked, inputProps } = useAfterPick(onPicked);
  // Searched only when this row or the list changes
  const { name, food } = ingredient;
  const suggestions = useMemo(() => (pickedName === name ? [] : suggestionsFor(foods, { name, food }, language)), [foods, name, food, language, pickedName]);
  return (
    <div className={["food-name-field", className].filter(Boolean).join(" ")} data-linked={linkedFoodOf(link) ? "" : undefined} data-picture={onOpenSheet ? "" : undefined}>
      <ComboBox
        aria-label={isLabelShown ? undefined : label}
        isRequired={!isLabelShown}
        isInvalid={error !== undefined}
        allowsCustomValue
        menuTrigger="input"
        className="w-full"
        inputValue={ingredient.name}
        onInputChange={onNameChange}
        selectedKey={null}
        defaultFilter={showAll}
        onSelectionChange={(key) => {
          const food = key == null || !foods ? undefined : foods.byId.get(String(key));
          if (!food || !foods) return;
          const name = textAfterPick(ingredient.name, foodNameIn(food, language));
          onPick(name, foodChoiceFor(foods, { ...ingredient, name }, language, food.id));
          picked();
        }}
      >
        {isLabelShown && <Label>{label}</Label>}
        <ComboBox.InputGroup>
          <ComboInput {...inputProps} className="food-name-field__input" placeholder={placeholder} onEnter={onEnter} />
        </ComboBox.InputGroup>
        <FieldError>{error}</FieldError>
        <ComboBox.Popover className="min-w-64">
          <ListBox aria-label={t("food.suggestions")}>
            {suggestions.map(({ food, alsoKnownAs }) => {
              const name = foodNameIn(food, language);
              return (
                <ListBox.Item key={food.id} id={food.id} textValue={name} className="food-option">
                  <FoodAvatar food={food} />
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate">{highlighted(name, ingredient.name)}</span>
                    {alsoKnownAs && <span className="hint truncate text-xs">{t("food.alsoKnownAs", { name: alsoKnownAs })}</span>}
                  </span>
                </ListBox.Item>
              );
            })}
          </ListBox>
        </ComboBox.Popover>
      </ComboBox>
      {onOpenSheet && <FoodPicture link={link} label={foodLabel(link, language, t)} onPress={onOpenSheet} />}
    </div>
  );
};
