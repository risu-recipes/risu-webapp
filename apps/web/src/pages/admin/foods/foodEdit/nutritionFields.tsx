import type { Nutrition } from "@risu/shared/foods/foodData";
import type { FC } from "react";
import { Button } from "@heroui/react";
import { nutrientKeys } from "@risu/shared/foods/foodData";
import { Download } from "lucide-react";
import { useTranslation } from "react-i18next";
import { OptionalNumberField } from "./optionalNumberField";

interface NutritionFieldsProps {
  nutrition: Nutrition;
  onChange: (nutrition: Nutrition) => void;
  onFillFromUsda: () => void;
}

/** The eight values per 100 g, each may stay empty, and the button that fills them in from the USDA list */
export const NutritionFields: FC<NutritionFieldsProps> = ({ nutrition, onChange, onFillFromUsda }) => {
  const { t } = useTranslation("foods");
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <span className="field-label">{t("edit.nutrition.perHundred")}</span>
        <Button variant="secondary" size="sm" onPress={onFillFromUsda}>
          <Download />
          {t("edit.nutrition.fill")}
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {nutrientKeys.map((key) => (
          <OptionalNumberField key={key} label={t(`edit.nutrition.${key}`)} value={nutrition[key]} onChange={(value) => onChange({ ...nutrition, [key]: value })} />
        ))}
      </div>
      <p className="hint">{t("edit.nutrition.hint")}</p>
    </div>
  );
};
