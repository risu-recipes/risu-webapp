import type { FoodNameEntry } from "@risu/shared/foods/foodApi";
import type { FoodIndex } from "@risu/shared/foods/linkRules";
import type { LucideIcon } from "lucide-react";
import type { FC, KeyboardEvent } from "react";
import { ComboBox, Input, ListBox } from "@heroui/react";
import { foodNameIn, searchFoods } from "@risu/shared/foods/search";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { FoodAvatar } from "@/components/recipe/foodAvatar/foodAvatar";

const maxSuggestions = 6;

/** The list is searched and ordered here, so the combo box shows it as it is */
const showAll = () => true;

interface FoodComboProps {
  foods: FoodIndex<FoodNameEntry>;
  /** Foods not to suggest, like the ones already chosen */
  exclude: readonly string[];
  label: string;
  placeholder: string;
  /** At the start of the field */
  icon: LucideIcon;
  onPick: (foodId: string) => void;
}

/** A field that suggests foods while typing (at most six, the most used first) and empties after a pick */
export const FoodCombo: FC<FoodComboProps> = ({ foods, exclude, label, placeholder, icon: Icon, onPick }) => {
  const { t, i18n } = useTranslation("find");
  const language = i18n.language;
  const [text, setText] = useState("");
  const suggestions = useMemo(() => {
    const open = foods.foods.filter((food) => !exclude.includes(food.id));
    return searchFoods(open, text, { language, limit: maxSuggestions, usesOf: (food) => food.uses });
  }, [foods, exclude, text, language]);
  const pick = (foodId: string) => {
    onPick(foodId);
    setText("");
  };
  const handleKey = (event: KeyboardEvent<HTMLInputElement>) => {
    // Enter takes the first suggestion unless one was chosen with the arrow keys (the combo box picks that one)
    if (event.key === "Enter" && text.trim() && suggestions.length > 0 && !event.currentTarget.getAttribute("aria-activedescendant")) {
      event.preventDefault();
      pick(suggestions[0].food.id);
    }
  };

  return (
    <div className="food-combo">
      <Icon className="food-combo__icon" aria-hidden />
      <ComboBox
        aria-label={label}
        allowsCustomValue
        menuTrigger="input"
        inputValue={text}
        onInputChange={setText}
        selectedKey={null}
        defaultFilter={showAll}
        onSelectionChange={(key) => key != null && pick(String(key))}
      >
        <ComboBox.InputGroup>
          <Input placeholder={placeholder} onKeyDown={handleKey} />
        </ComboBox.InputGroup>
        <ComboBox.Popover>
          <ListBox aria-label={t("have.suggestions")}>
            {suggestions.map(({ food }) => {
              const name = foodNameIn(food, language);
              return (
                <ListBox.Item key={food.id} id={food.id} textValue={name} className="food-option">
                  <FoodAvatar food={food} />
                  <span className="truncate">{name}</span>
                </ListBox.Item>
              );
            })}
          </ListBox>
        </ComboBox.Popover>
      </ComboBox>
    </div>
  );
};
