import type { FoodNameEntry } from "@risu/shared/foods/foodApi";
import type { FoodIndex } from "@risu/shared/foods/linkRules";
import type { FC } from "react";
import { Tag, TagGroup } from "@heroui/react";
import { Search } from "lucide-react";
import { useTranslation } from "react-i18next";
import { FoodAvatar } from "../../components/foodAvatar/foodAvatar";
import { foodChipName, foodsOf } from "../../utils/foods/foodText";
import { FoodCombo } from "./foodCombo";

interface FoodChipInputProps {
  foods: FoodIndex<FoodNameEntry>;
  /** The chosen food ids, in the order they were added */
  value: string[];
  onChange: (foodIds: string[]) => void;
}

/** The search field of "What I have": the chosen foods as removable chips, and a field that suggests foods while typing */
export const FoodChipInput: FC<FoodChipInputProps> = ({ foods, value, onChange }) => {
  const { t, i18n } = useTranslation("home");
  const chosen = foodsOf(foods.byId, value);
  return (
    <div className="have-input">
      <Search className="have-input__icon" aria-hidden />
      {chosen.length > 0 && (
        <TagGroup aria-label={t("have.chosen")} onRemove={(keys) => onChange(value.filter((id) => !keys.has(id)))}>
          <TagGroup.List>
            {chosen.map((food) => {
              const name = foodChipName(food, i18n.language);
              return (
                <Tag key={food.id} id={food.id} textValue={name}>
                  <FoodAvatar food={food} />
                  {name}
                  {/* React Aria adds the chip's name after it: "Remove Eggs" */}
                  <Tag.RemoveButton aria-label={t("have.removeFood")} />
                </Tag>
              );
            })}
          </TagGroup.List>
        </TagGroup>
      )}
      <FoodCombo
        foods={foods}
        exclude={value}
        label={t("have.input")}
        placeholder={chosen.length > 0 ? t("have.addMore") : t("have.placeholder")}
        className="have-input__field"
        onPick={(foodId) => !value.includes(foodId) && onChange([...value, foodId])}
        // Backspace in the empty field takes the last food away, as in other chip fields
        onBackspace={() => value.length > 0 && onChange(value.slice(0, -1))}
      />
    </div>
  );
};
