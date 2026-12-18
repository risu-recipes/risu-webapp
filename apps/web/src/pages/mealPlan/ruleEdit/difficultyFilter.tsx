import type { FC, Key } from "react";
import { Label, ListBox, Select } from "@heroui/react";
import { useTranslation } from "react-i18next";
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
    <Select value={difficultyCapId(value)} onChange={(key: Key | null) => key !== null && onChange(difficultyCapValue(String(key)))}>
      <Label>{t("rules.form.maxDifficulty")}</Label>
      <Select.Trigger>
        <Select.Value />
        <Select.Indicator />
      </Select.Trigger>
      <Select.Popover>
        <ListBox>
          {options.map((id) => {
            const text = id === "any" ? t("rules.form.anyDifficulty") : t(`common:difficulty.${id}`);
            return (
              <ListBox.Item key={id} id={id} textValue={text}>
                {text}
                <ListBox.ItemIndicator />
              </ListBox.Item>
            );
          })}
        </ListBox>
      </Select.Popover>
    </Select>
  );
};
