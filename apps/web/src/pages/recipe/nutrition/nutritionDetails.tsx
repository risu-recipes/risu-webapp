import type { RecipeNutrition } from "@risu/shared/recipe";
import type { FC } from "react";
import type { NutritionComparison, ServingSuggestion } from "../../../utils/nutrition/cardModel";
import { Chip, ListBox } from "@heroui/react";
import { Sparkles } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { SettingsRow } from "../../../components/settingsRow/settingsRow";
import { formatPercent, formatWhole } from "../../../utils/numberUtils";
import { suggestionText } from "../../../utils/nutrition/servingsText";
import { DayBar } from "./dayBar";
import { NutrientRows } from "./nutrientRows";
import { NutritionTotal } from "./nutritionTotal";

export const nutritionSettingsPath = "/settings/nutrition";

const SuggestionBox: FC<{ suggestion: ServingSuggestion }> = ({ suggestion }) => {
  const { t } = useTranslation("recipe");
  return (
    <div className="nutrition-box">
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="font-semibold wrap-anywhere">{suggestionText(t, suggestion)}</span>
        <span className="hint text-sm">{t(`nutrition.suggestionMeal.${suggestion.meal}`, { kcal: formatWhole(suggestion.kcal), percent: formatPercent(suggestion.percent) })}</span>
      </div>
    </div>
  );
};

interface NutritionDetailsProps {
  nutrition: RecipeNutrition;
  comparison: NutritionComparison | null;
  dayKcal: number;
  /** Signed in without daily needs: a tip to add them */
  offerSetUp: boolean;
  /** Signed in with daily needs: a link to change them */
  offerEdit: boolean;
}

/** The opened card: the bar with the meal mark, the serving suggestion, highlight chips and a row per nutrient */
export const NutritionDetails: FC<NutritionDetailsProps> = ({ nutrition, comparison, dayKcal, offerSetUp, offerEdit }) => {
  const { t } = useTranslation("recipe");
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2">
        <NutritionTotal kcal={nutrition.values.kcal} comparison={comparison} />
        {comparison && <DayBar comparison={comparison} dayKcal={dayKcal} withMarkLabel />}
      </div>
      {comparison?.suggestion && <SuggestionBox suggestion={comparison.suggestion} />}
      {comparison && comparison.highlights.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label={t("nutrition.highlights")}>
          {comparison.highlights.map(({ key, kind }) => (
            <li key={key}>
              <Chip size="sm" variant="soft" color={kind === "good" ? "success" : "warning"}>{t(`nutrition.highlight.${key}`)}</Chip>
            </li>
          ))}
        </ul>
      )}
      <NutrientRows rows={comparison?.rows ?? null} values={nutrition.values} isPersonal={comparison?.isPersonal ?? false} />
      <p className="hint text-sm">
        {t("nutrition.basedOn", { counted: nutrition.counted, total: nutrition.total })}
        {offerEdit && (
          <>
            {" "}
            <Link to={nutritionSettingsPath} className="text-link font-semibold">{t("nutrition.editNeeds")}</Link>
          </>
        )}
      </p>
      {offerSetUp && (
        <ListBox aria-label={t("nutrition.tipTitle")} className="border-separator -mx-4 -mb-2 border-t pt-1">
          <SettingsRow id="nutrition-tip" icon={<Sparkles />} title={t("nutrition.tipTitle")} description={t("nutrition.tipText")} href={nutritionSettingsPath} />
        </ListBox>
      )}
    </div>
  );
};
