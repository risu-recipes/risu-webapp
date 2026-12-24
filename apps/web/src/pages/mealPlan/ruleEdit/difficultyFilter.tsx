import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { OptionSelect } from "@/components/fields/optionSelect/optionSelect";
import { difficultyCapId, difficultyCapValue } from "../utils/ruleForm";

interface DifficultyFilterProps {
  value: number | null;
  onChange: (maxDifficulty: number | null) => void;
}

const options = ["any", "easy", "medium"] as const;

/** Max difficulty as a choice of levels; "Any" means no limit. */
export const DifficultyFilter: FC<DifficultyFilterProps> = ({ value, onChange }) => {
  const { t } = useTranslation(["mealPlan", "common"]);
  return (
    <OptionSelect
      label={t("rules.form.maxDifficulty")}
      options={options.map((id) => ({ id, label: id === "any" ? t("rules.form.anyDifficulty") : t(`common:difficulty.${id}`) }))}
      value={difficultyCapId(value)}
      onChange={(id) => onChange(difficultyCapValue(id))}
    />
  );
};
