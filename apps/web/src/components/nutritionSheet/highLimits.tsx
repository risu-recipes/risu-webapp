import type { FC } from "react";
import { highlightRules } from "@risu/shared/nutrition/highlights";
import { useTranslation } from "react-i18next";
import { formatNumber, formatPercent } from "../../utils/numberUtils";
import { NutritionRow } from "./nutritionRow";

/** From when a nutrient is called high, in the colours of the card's highlights: "High salt, over 1.8 g" */
export const HighLimits: FC = () => {
  const { t } = useTranslation("recipe");
  const rows = highlightRules.map((rule) => ({
    ...rule,
    limit: rule.unit === "energyPercent"
      ? t("nutrition.sheet.limitEnergy", { percent: formatPercent(rule.limit) })
      : t(rule.unit === "gramsPer100Kcal" ? "nutrition.sheet.limitPer100Kcal" : "nutrition.sheet.limitGrams", { grams: formatNumber(rule.limit) }),
  }));
  return (
    <ul className="nutrition-rows" aria-label={t("nutrition.sheet.high")}>
      {rows.map(({ key, kind, limit }) => (
        <NutritionRow key={key} label={<span className={`nutrition-highlight--${kind}`}>{t(`nutrition.highlight.${key}`)}</span>} value={limit} />
      ))}
    </ul>
  );
};
