import type { FC } from "react";
import type { RecipePatch } from "../recipeEditor/useRecipeEditor";
import { Label, NumberField } from "@heroui/react";
import { difficultyLevels } from "@risu/shared/recipe";
import { useTranslation } from "react-i18next";
import { ChipGroup } from "@/components/fields/chipGroup/chipGroup";
import { DecimalInput } from "@/components/fields/decimalInput/decimalInput";
import { NUMBER_FIELD_FORMAT } from "@/utils/numberUtils";
import { difficultyLevel } from "@/utils/recipeUtils/recipeFacts";
import { levelDifficulty, minutesToSeconds, secondsToMinutes } from "../utils/editorInput";

interface TimesFieldsProps {
  prepTime: number;
  cookingTime: number;
  difficulty: number;
  onChange: (patch: RecipePatch) => void;
}

interface MinutesFieldProps {
  label: string;
  seconds: number;
  onChange: (seconds: number) => void;
}

/** Minutes input that keeps the value in seconds, with "min" inside the field. */
const MinutesField: FC<MinutesFieldProps> = ({ label, seconds, onChange }) => {
  const { t } = useTranslation("editor");
  return (
    <NumberField
      formatOptions={NUMBER_FIELD_FORMAT}
      minValue={0}
      value={secondsToMinutes(seconds)}
      onChange={(minutes) => onChange(minutesToSeconds(minutes))}
    >
      <Label>{label}</Label>
      <NumberField.Group className="grid-cols-[minmax(0,1fr)_auto]">
        <DecimalInput />
        <span className="hint pe-3">{t("times.minutes")}</span>
      </NumberField.Group>
    </NumberField>
  );
};

/** Prep and cook time and the difficulty in its three levels; pressing the chosen level again clears it. */
export const TimesFields: FC<TimesFieldsProps> = ({ prepTime, cookingTime, difficulty, onChange }) => {
  const { t } = useTranslation(["editor", "common"]);
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <MinutesField label={t("times.prepTime")} seconds={prepTime} onChange={(prepTime) => onChange({ prepTime })} />
        <MinutesField label={t("times.cookTime")} seconds={cookingTime} onChange={(cookingTime) => onChange({ cookingTime })} />
      </div>
      <ChipGroup
        layout="segmented"
        selectionMode="single"
        allowEmpty
        label={t("times.difficulty")}
        options={difficultyLevels.map((level) => ({ id: level, label: t(`common:difficulty.${level}`) }))}
        value={difficulty > 0 ? difficultyLevel(difficulty) : ""}
        onChange={(level) => onChange({ difficulty: level ? levelDifficulty[level as keyof typeof levelDifficulty] : 0 })}
      />
    </>
  );
};
