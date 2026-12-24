import type { RecipeNutrition } from "@risu/shared/recipe";
import type { FC } from "react";
import type { NutritionComparison } from "../../../utils/nutrition/cardModel";
import { Button } from "@heroui/react";
import { ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { NutrientRows } from "./nutrientRows";

interface NutritionDetailsProps {
  nutrition: RecipeNutrition;
  comparison: NutritionComparison | null;
  /** Opens "How these numbers work", which also names the ingredients that were left out */
  onAbout: () => void;
}

/** What the opened card adds: a row per nutrient, and how many ingredients the estimate is from */
export const NutritionDetails: FC<NutritionDetailsProps> = ({ nutrition, comparison, onAbout }) => {
  const { t } = useTranslation("recipe");
  return (
    <div className="border-separator flex flex-col gap-1.5 border-t pt-1">
      <NutrientRows rows={comparison?.rows ?? null} values={nutrition.values} />
      <Button variant="ghost" size="sm" className="nutrition-footnote" onPress={onAbout}>
        {t("nutrition.basedOn", { counted: nutrition.counted, total: nutrition.total })}
        <ChevronRight />
      </Button>
    </div>
  );
};
