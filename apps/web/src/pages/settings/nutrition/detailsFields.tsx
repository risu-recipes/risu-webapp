import type { FC } from "react";
import type { DraftErrors, NutritionDraft } from "../../../utils/nutrition/nutritionForm";
import { nutritionFormulas } from "@risu/shared/nutrition/profile";
import { useTranslation } from "react-i18next";
import { SegmentedControl } from "../../../components/segmentedControl/segmentedControl";
import { ActivityField } from "./activityField";
import { BodyFields } from "./bodyFields";
import { GoalSlider } from "./goalSlider";

interface DetailsFieldsProps {
  draft: NutritionDraft;
  errors: DraftErrors;
  imperial: boolean;
  onChange: (patch: Partial<NutritionDraft>) => void;
}

/** "From my details": formula, year of birth, height, weight, activity and goal */
export const DetailsFields: FC<DetailsFieldsProps> = ({ draft, errors, imperial, onChange }) => {
  const { t } = useTranslation("settings");
  const errorOf = (field: "formula" | "activity") => errors[field] && t(`nutrition.errors.${field}.required`);
  return (
    <>
      <div className="flex flex-col gap-1.5">
        <p className="field-label">{t("nutrition.formula")}</p>
        <SegmentedControl
          label={t("nutrition.formula")}
          options={nutritionFormulas.map((id) => ({ id, label: t(`nutrition.formulas.${id}`) }))}
          value={draft.formula}
          onChange={(formula) => onChange({ formula })}
        />
        {errorOf("formula") ? <p role="alert" className="text-danger text-xs">{errorOf("formula")}</p> : <p className="hint text-xs">{t("nutrition.formulaHint")}</p>}
      </div>
      <BodyFields draft={draft} errors={errors} imperial={imperial} onChange={onChange} />
      <ActivityField value={draft.activity} onChange={(activity) => onChange({ activity })} error={errorOf("activity")} />
      <GoalSlider value={draft.goalPercent} onChange={(goalPercent) => onChange({ goalPercent })} />
    </>
  );
};
