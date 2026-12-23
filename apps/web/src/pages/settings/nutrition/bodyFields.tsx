import type { FC } from "react";
import type { DraftErrors, NutritionDraft } from "../../../utils/nutrition/nutritionForm";
import { birthYearRange, heightRangeCm, weightRangeKg } from "@risu/shared/nutrition/profile";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { imperialRanges } from "../../../utils/nutrition/bodyUnits";
import { UnitNumberField } from "./unitNumberField";

interface BodyFieldsProps {
  draft: NutritionDraft;
  errors: DraftErrors;
  imperial: boolean;
  onChange: (patch: Partial<NutritionDraft>) => void;
}

/** Born in, height and weight in one row; feet, inches and pounds with imperial units */
export const BodyFields: FC<BodyFieldsProps> = ({ draft, errors, imperial, onChange }) => {
  const { t } = useTranslation("settings");
  const [year] = useState(() => new Date().getFullYear());
  const years = birthYearRange(year);
  const ranges = imperialRanges(heightRangeCm, weightRangeKg);
  const heightRange = imperial
    ? { min: t("nutrition.heightFtIn", ranges.height.min), max: t("nutrition.heightFtIn", ranges.height.max) }
    : { min: t("nutrition.heightCm", { cm: heightRangeCm.min }), max: t("nutrition.heightCm", { cm: heightRangeCm.max }) };
  const weightRange = imperial
    ? { min: t("nutrition.weightLb", { lb: ranges.weight.min }), max: t("nutrition.weightLb", { lb: ranges.weight.max }) }
    : { min: t("nutrition.weightKg", { kg: weightRangeKg.min }), max: t("nutrition.weightKg", { kg: weightRangeKg.max }) };
  const error = (field: "birthYear" | "height" | "weight", values: Record<string, string | number>) => errors[field] && t(`nutrition.errors.${field}.${errors[field]}`, values);
  const heightError = error("height", heightRange);

  return (
    <div className="grid grid-cols-3 items-start gap-2.5">
      <UnitNumberField label={t("nutrition.bornIn")} value={draft.birthYear} onChange={(birthYear) => onChange({ birthYear })} error={error("birthYear", years)} />
      {imperial ? (
        <div role="group" aria-labelledby="nutrition-height-label" className="flex min-w-0 flex-col gap-1">
          <span id="nutrition-height-label" className="field-label">{t("nutrition.height")}</span>
          <div className="flex gap-1">
            <UnitNumberField label={t("nutrition.feet")} isLabelHidden value={draft.heightFt} onChange={(heightFt) => onChange({ heightFt })} unit={t("nutrition.unit.ft")} isInvalid={!!heightError} />
            <UnitNumberField label={t("nutrition.inches")} isLabelHidden value={draft.heightIn} onChange={(heightIn) => onChange({ heightIn })} unit={t("nutrition.unit.in")} isInvalid={!!heightError} />
          </div>
          {heightError && <p role="alert" className="text-danger text-xs">{heightError}</p>}
        </div>
      ) : (
        <UnitNumberField label={t("nutrition.height")} value={draft.heightCm} onChange={(heightCm) => onChange({ heightCm })} unit={t("nutrition.unit.cm")} error={heightError} />
      )}
      {imperial
        ? <UnitNumberField label={t("nutrition.weight")} value={draft.weightLb} onChange={(weightLb) => onChange({ weightLb })} unit={t("nutrition.unit.lb")} error={error("weight", weightRange)} />
        : <UnitNumberField label={t("nutrition.weight")} value={draft.weightKg} onChange={(weightKg) => onChange({ weightKg })} unit={t("nutrition.unit.kg")} error={error("weight", weightRange)} />}
    </div>
  );
};
