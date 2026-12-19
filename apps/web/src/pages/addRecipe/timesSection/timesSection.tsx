import type { FC } from "react";
import type { RecipeDraft } from "../../../models/recipe";
import {
  Card,
  Label,
  NumberField,
  ToggleButton,
  ToggleButtonGroup,
} from "@heroui/react";
import { useTranslation } from "react-i18next";
import { DecimalInput } from "../../../components/decimalInput/decimalInput";
import { StarRating } from "../../../components/starRating/starRating";
import { NUMBER_FIELD_FORMAT } from "../../../utils/numberUtils";
import { minutesToSeconds, nextRating, secondsToMinutes } from "../utils/editorInput";

interface TimesSectionProps {
  recipe: RecipeDraft;
  onChange: (patch: Partial<RecipeDraft>) => void;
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

export const TimesSection: FC<TimesSectionProps> = ({ recipe, onChange }) => {
  const { t } = useTranslation("editor");
  return (
    <Card>
      <Card.Content className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <MinutesField
            label={t("times.prepTime")}
            seconds={recipe.prepTime}
            onChange={(prepTime) => onChange({ prepTime })}
          />
          <MinutesField
            label={t("times.cookTime")}
            seconds={recipe.cookingTime}
            onChange={(cookingTime) => onChange({ cookingTime })}
          />
        </div>
        <div className="flex flex-col gap-2">
          <span className="section-label">{t("times.difficulty")}</span>
          <ToggleButtonGroup
            fullWidth
            aria-label={t("times.difficulty")}
            selectionMode="single"
            selectedKeys={new Set([String(Math.round(recipe.difficulty))])}
            onSelectionChange={(keys) => {
              const [key] = Array.from(keys);
              onChange({ difficulty: key ? Number(key) : 0 });
            }}
          >
            {[1, 2, 3, 4, 5].map((level) => (
              <ToggleButton key={level} id={String(level)}>
                {level > 1 && <ToggleButtonGroup.Separator />}
                {level}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        </div>
        <div className="flex items-center justify-between">
          <span className="section-label">{t("times.rating")}</span>
          <StarRating
            value={recipe.rating}
            onChange={(stars) => onChange({ rating: nextRating(recipe.rating ?? 0, stars) || null })}
          />
        </div>
      </Card.Content>
    </Card>
  );
};
