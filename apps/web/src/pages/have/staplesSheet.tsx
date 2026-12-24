import type { FoodNameEntry } from "@risu/shared/foods/foodApi";
import type { FoodIndex } from "@risu/shared/foods/linkRules";
import type { Staples } from "@risu/shared/foods/pantry";
import type { FC } from "react";
import { Button, Card } from "@heroui/react";
import { oftenAtHome } from "@risu/shared/foods/pantry";
import { foodNameIn } from "@risu/shared/foods/search";
import { Plus, X } from "lucide-react";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { FoodAvatar } from "../../components/foodAvatar/foodAvatar";
import { ResponsiveDialog } from "../../components/responsiveDialog/responsiveDialog";
import { foodsOf } from "../../utils/foods/foodText";
import { FoodAddChips } from "./foodAddChips";
import { FoodCombo } from "./foodCombo";

/** How many of the foods often at home are offered at a time */
const oftenShown = 4;

interface StaplesSheetProps {
  staples: Staples;
  foods: FoodIndex<FoodNameEntry>;
  /** Saves the list; answers whether it worked */
  onSave: (foodIds: string[]) => Promise<boolean>;
  onClose: () => void;
}

/**
 * "Always at home": the foods that count as there in every search, changed here and saved with Done or when the sheet
 * is dismissed; Cancel leaves them as they were
 */
export const StaplesSheet: FC<StaplesSheetProps> = ({ staples, foods, onSave, onClose }) => {
  const { t, i18n } = useTranslation("home");
  const [foodIds, setFoodIds] = useState(staples.foodIds);
  const [isSaving, setIsSaving] = useState(false);
  const chosen = foodsOf(foods.byId, foodIds);
  const often = foodsOf(foods.byId, oftenAtHome.filter((id) => !foodIds.includes(id))).slice(0, oftenShown);
  const add = (foodId: string) => setFoodIds((ids) => (ids.includes(foodId) ? ids : [...ids, foodId]));

  // A save that failed lets the sheet close without saving, so nobody is kept in it
  const [hasFailed, setHasFailed] = useState(false);
  const savingRef = useRef(false);

  const finish = async () => {
    if (savingRef.current) return;
    const changed = foodIds.length !== staples.foodIds.length || foodIds.some((id, index) => id !== staples.foodIds[index]);
    if (changed) {
      savingRef.current = true;
      setIsSaving(true);
      const saved = await onSave(foodIds);
      savingRef.current = false;
      setIsSaving(false);
      if (!saved) {
        setHasFailed(true);
        return;
      }
    }
    onClose();
  };

  const dismiss = () => {
    if (savingRef.current) return;
    if (hasFailed) onClose();
    else void finish();
  };

  return (
    <ResponsiveDialog isOpen onOpenChange={(isOpen) => !isOpen && dismiss()} title={t("staples.title")}>
      <ResponsiveDialog.Body className="flex flex-col gap-4">
        <p className="hint">{staples.household ? t("staples.introHousehold") : t("staples.intro")}</p>
        <FoodCombo foods={foods} exclude={foodIds} label={t("staples.add")} placeholder={t("staples.add")} icon={<Plus className="food-combo__icon" aria-hidden />} className="food-combo" onPick={add} />
        {chosen.length > 0 ? (
          <Card className="list-card">
            <ul aria-label={t("staples.title")}>
              {chosen.map((food) => {
                const name = foodNameIn(food, i18n.language);
                return (
                  <li key={food.id} className="list-row px-3">
                    <FoodAvatar food={food} />
                    <span className="staples-sheet__name min-w-0 flex-1 truncate">{name}</span>
                    <Button
                      isIconOnly
                      size="sm"
                      variant="ghost"
                      aria-label={t("staples.remove", { name })}
                      onPress={() => setFoodIds((ids) => ids.filter((id) => id !== food.id))}
                    >
                      <X />
                    </Button>
                  </li>
                );
              })}
            </ul>
          </Card>
        ) : (
          <p className="hint">{t("staples.empty")}</p>
        )}
        <FoodAddChips label={t("staples.often")} foods={often} onAdd={add} />
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer>
        <ResponsiveDialog.Cancel onPress={() => !savingRef.current && onClose()} />
        <Button variant="primary" isPending={isSaving} onPress={() => void finish()}>{t("staples.done")}</Button>
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
