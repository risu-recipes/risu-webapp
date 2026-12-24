import type { FoodNameEntry } from "@risu/shared/foods/foodApi";
import type { FC } from "react";
import { Button } from "@heroui/react";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { FoodAvatar } from "../../components/foodAvatar/foodAvatar";
import { foodChipName } from "../../utils/foods/foodText";

interface FoodAddChipsProps {
  label: string;
  foods: FoodNameEntry[];
  onAdd: (foodId: string) => void;
  /** One row that scrolls sideways to the screen edges, its label only for screen readers */
  isRow?: boolean;
}

/** Foods to add with one tap: a small heading and chips with each food's picture */
export const FoodAddChips: FC<FoodAddChipsProps> = ({ label, foods, onAdd, isRow = false }) => {
  const { i18n } = useTranslation();
  const listRef = useRef<HTMLUListElement>(null);
  // An added food leaves the list, and the focus would go with its chip: the one that takes its place gets it
  const addedAtRef = useRef<number | null>(null);
  const shown = foods.map((food) => food.id).join(",");
  useEffect(() => {
    if (addedAtRef.current === null) return;
    const chips = listRef.current?.querySelectorAll("button") ?? [];
    chips[Math.min(addedAtRef.current, chips.length - 1)]?.focus({ preventScroll: true });
    addedAtRef.current = null;
  }, [shown]);

  if (foods.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      {!isRow && <p className="section-label">{label}</p>}
      <ul ref={listRef} aria-label={label} className={isRow ? "scroll-row -mx-5 flex gap-2 px-5 pb-1" : "flex flex-wrap gap-2"}>
        {foods.map((food, index) => (
          <li key={food.id} className="shrink-0">
            <Button
              size="sm"
              variant="secondary"
              className="food-add-chip"
              onPress={() => {
                addedAtRef.current = index;
                onAdd(food.id);
              }}
            >
              <FoodAvatar food={food} />
              {foodChipName(food, i18n.language)}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
};
