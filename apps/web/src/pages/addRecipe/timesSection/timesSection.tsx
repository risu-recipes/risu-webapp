import type { FC } from "react";
import type { RecipeDraft } from "../../../models/recipe";
import type { RecipePatch } from "../recipeEditor/useRecipeEditor";
import { Card, Label, NumberField } from "@heroui/react";
import { memo } from "react";
import { useTranslation } from "react-i18next";
import { ChipGroup } from "../../../components/chipGroup/chipGroup";
import { DecimalInput } from "../../../components/decimalInput/decimalInput";
import { StarRating } from "../../../components/starRating/starRating";
import { NUMBER_FIELD_FORMAT } from "../../../utils/numberUtils";
import { minutesToSeconds, nextRating, secondsToMinutes } from "../utils/editorInput";

interface TimesSectionProps {
  prepTime: number;
  cookingTime: number;
  difficulty: number;
  rating: RecipeDraft["rating"];
  onChange: (patch: RecipePatch) => void;
}

interface MinutesFieldProps {
  label: string;
  seconds: number;
  onChange: (seconds: number) => void;
}

/** Minutes input that keeps the value in seconds. */
const MinutesField: FC<MinutesFieldProps> = ({ label, seconds, onChange }) => (
  <NumberField
    formatOptions={NUMBER_FIELD_FORMAT}
    minValue={0}
    value={secondsToMinutes(seconds)}
    onChange={(minutes) => onChange(minutesToSeconds(minutes))}
  >
    <Label>{label}</Label>
    <NumberField.Group>
      <DecimalInput />
    </NumberField.Group>
  </NumberField>
);

export const TimesSection = memo(({ prepTime, cookingTime, difficulty, rating, onChange }: TimesSectionProps) => {
  const { t } = useTranslation("editor");
  return (
    <Card>
      <Card.Content className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <MinutesField
            label={t("times.prepTime")}
            seconds={prepTime}
            onChange={(prepTime) => onChange({ prepTime })}
          />
          <MinutesField
            label={t("times.cookTime")}
            seconds={cookingTime}
            onChange={(cookingTime) => onChange({ cookingTime })}
          />
        </div>
        <ChipGroup
          layout="segmented"
          selectionMode="single"
          allowEmpty
          label={t("times.difficulty")}
          options={[1, 2, 3, 4, 5].map((level) => ({ id: String(level), label: String(level) }))}
          value={String(Math.round(difficulty))}
          onChange={(key) => onChange({ difficulty: key ? Number(key) : 0 })}
        />
        <div className="flex items-center justify-between">
          <span className="field-label">{t("times.rating")}</span>
          <StarRating
            value={rating}
            onChange={(stars) => onChange({ rating: nextRating(rating ?? 0, stars) || null })}
          />
        </div>
      </Card.Content>
    </Card>
  );
});
