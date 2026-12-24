import type { MealPlanSlot } from "@risu/shared/mealPlan";
import type { FC } from "react";
import type { PlannedRecipe } from "../utils/rangeToList";
import { useTranslation } from "react-i18next";
import { ServingsField } from "@/components/fields/servingsField/servingsField";
import { dayLabel } from "@/utils/dates/dayLabels";
import { EntryPhoto } from "../entryPhoto/entryPhoto";
import { slotLabel } from "../utils/planEntries";

interface PlannedRecipeRowProps {
  recipe: PlannedRecipe;
  slots: MealPlanSlot[];
  servings: number;
  onServings: (servings: number) => void;
}

/** A recipe planned in the range, where, and the servings to shop for. */
export const PlannedRecipeRow: FC<PlannedRecipeRowProps> = ({ recipe, slots, servings, onServings }) => {
  const { t } = useTranslation("mealPlan");
  const where = recipe.places.map(({ date, slotId }) => {
    const slot = slots.find((candidate) => candidate.id === slotId);
    return slot ? `${dayLabel(date)} · ${slotLabel(slot)}` : dayLabel(date);
  });
  return (
    <li className="list-row gap-3 px-3 py-2">
      <EntryPhoto recipe={{ ...recipe, id: recipe.recipeId }} className="rounded-control size-10 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="row-title truncate">{recipe.title}</p>
        <p className="hint truncate">{where.join(", ")}</p>
      </div>
      {recipe.hasServings
        ? <ServingsField label={t("list.servingsOf", { title: recipe.title })} servings={servings} onChange={onServings} />
        : <span className="hint max-w-24 text-end">{t("list.asWritten")}</span>}
    </li>
  );
};
