import type { FoodNameEntry } from "@risu/shared/foods/foodApi";
import type { FoodIndex } from "@risu/shared/foods/linkRules";
import type { FC } from "react";
import { Check, Search } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { getCookSuggestions } from "../../../api/cook";
import { ChipGroup } from "../../../components/chipGroup/chipGroup";
import { FoodAvatar } from "../../../components/foodAvatar/foodAvatar";
import { FoodChipsLoading } from "../../../components/loading/foodChipsLoading";
import { SectionError } from "../../../components/sectionError/sectionError";
import { useAsync } from "../../../hooks/useAsync";
import { foodChipName } from "../../../utils/foods/foodText";
import { toggled } from "../findParams";
import { FoodCombo } from "./foodCombo";
import { offeredFoods } from "./offeredFoods";

interface IngredientPickerProps {
  foods: FoodIndex<FoodNameEntry> | null;
  error: unknown;
  onRetry: () => void;
  picked: readonly string[];
  onPick: (change: (picks: string[]) => string[]) => void;
  /** A change loads the offered foods again (the staples were saved, recipes changed) */
  refreshKey: number;
}

/** The foods recipes use most as chips to tap, in groups, and a search for any other food */
export const IngredientPicker: FC<IngredientPickerProps> = ({ foods, error, onRetry, picked, onPick, refreshKey }) => {
  const { t, i18n } = useTranslation("find");
  const suggestions = useAsync(getCookSuggestions, refreshKey);
  // Every food picked while this is open stays where it is, so one tapped by mistake can be tapped again
  const [seen, setSeen] = useState(picked);
  if (picked.some((id) => !seen.includes(id))) setSeen([...new Set([...seen, ...picked])]);

  if (error !== undefined) return <SectionError message={t("have.foodsFailed")} onRetry={onRetry} />;
  if (!foods) return <FoodChipsLoading />;
  const groups = offeredFoods(foods.byId, suggestions.data?.foodIds ?? [], seen);
  return (
    <>
      <FoodCombo
        foods={foods}
        exclude={picked}
        label={t("have.search")}
        placeholder={t("have.search")}
        icon={Search}
        onPick={(id) => onPick((picks) => (picks.includes(id) ? picks : [...picks, id]))}
      />
      {suggestions.isLoading && <FoodChipsLoading />}
      {suggestions.error !== undefined && <SectionError message={t("have.suggestionsFailed")} onRetry={suggestions.retry} />}
      {!suggestions.isLoading && groups.map((group) => {
        const on = group.foods.map((food) => food.id).filter((id) => picked.includes(id));
        return (
          <ChipGroup
            key={group.id}
            heading="section"
            label={t(`have.groups.${group.id}`)}
            options={group.foods.map((food) => ({
              id: food.id,
              label: foodChipName(food, i18n.language),
              icon: picked.includes(food.id) ? <span className="food-chip__check" aria-hidden><Check /></span> : <FoodAvatar food={food} />,
              chipProps: { className: "food-chip" },
            }))}
            value={on}
            onChange={(next) => {
              const changed = [...on.filter((id) => !next.includes(id)), ...next.filter((id) => !on.includes(id))];
              onPick((picks) => changed.reduce(toggled, picks));
            }}
          />
        );
      })}
      {!suggestions.isLoading && suggestions.error === undefined && groups.length === 0 && <p className="hint">{t("have.noSuggestions")}</p>}
    </>
  );
};
