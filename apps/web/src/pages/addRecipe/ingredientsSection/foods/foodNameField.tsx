import type { FC, KeyboardEvent, ReactNode } from "react";
import type { Ingredient } from "../../../../models/recipe";
import type { FoodLink } from "./editorFoods";
import { ComboBox, FieldError, Input, Label, ListBox } from "@heroui/react";
import { foodChoiceFor } from "@risu/shared/foods/linkRules";
import { foodNameIn, textAfterPick } from "@risu/shared/foods/search";
import { use, useMemo } from "react";
import { ComboBoxStateContext } from "react-aria-components";
import { useTranslation } from "react-i18next";
import { FoodAvatar } from "../../../../components/foodAvatar/foodAvatar";
import { foodLabel, linkedFoodOf, suggestionsFor } from "./editorFoods";
import { FoodPicture } from "./foodPicture";
import { useFoods } from "./foodsContext";

interface FoodNameFieldProps {
  ingredient: Ingredient;
  /** How the ingredient is linked, as the picture shows it (matched after a short pause while typing) */
  link: FoodLink;
  /** The name a suggestion was just picked for: no suggestions until it is typed on, so the list closes */
  pickedName: string | null;
  label: string;
  /** Shows the label above the field instead of only naming it */
  isLabelShown?: boolean;
  placeholder?: string;
  className?: string;
  /** Shown under the field, which is marked invalid */
  error?: string;
  /** A new name: the caller applies the link rules (a choice goes back to automatic once the name drops it) */
  onNameChange: (name: string) => void;
  /** A picked suggestion: the completed name and the food to store with it */
  onPick: (name: string, food: string | undefined) => void;
  /** Opens the food sheet from the picture in the field; without it there is no picture */
  onOpenSheet?: () => void;
  /** Enter, unless the user arrowed into the suggestions to pick one */
  onEnter?: (e: KeyboardEvent) => void;
}

/** The searched text in a food name, bold ("Red **oni**on") */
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

/** The list is searched and ordered here, so the combo box shows it as it is */
const showAll = () => true;

/** The name input; Enter moves on unless an option of the open list was reached with the arrow keys */
const NameInput: FC<Pick<FoodNameFieldProps, "placeholder" | "onEnter">> = ({ placeholder, onEnter }) => {
  const state = use(ComboBoxStateContext);
  // The state as last rendered: picking with Enter has already run when this handler is called
  const hasFocusedOption = Boolean(state?.isOpen && state.selectionManager.focusedKey != null);
  return (
    <Input
      placeholder={placeholder}
      className="food-name-field__input"
      onKeyDown={(e) => {
        if (e.key === "Enter" && hasFocusedOption) return;
        onEnter?.(e);
      }}
    />
  );
};

/**
 * The ingredient name: free text that suggests foods after typing (at most six, none highlighted on its own), with
 * the linked food's picture inside on the left. Picking never takes away text: it completes the word being typed, or
 * only links the food when more was typed.
 */
export const FoodNameField: FC<FoodNameFieldProps> = ({ ingredient, link, pickedName, label, isLabelShown, placeholder, className, error, onNameChange, onPick, onOpenSheet, onEnter }) => {
  const { t } = useTranslation("editor");
  const { foods, language } = useFoods();
  // Searched only when the name, its food or the list changes, not when another row is typed in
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
        }}
      >
        {isLabelShown && <Label>{label}</Label>}
        <ComboBox.InputGroup>
          <NameInput placeholder={placeholder} onEnter={onEnter} />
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
