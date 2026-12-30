import type { Diet } from "@risu/shared/foods/contents";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { ChoiceList } from "@/components/lists/choiceList/choiceList";
import { dietName } from "@/utils/foods/contentText";

const NONE = "none";
const order = ["vegetarian", "vegan", "pescetarian"] as const satisfies readonly Diet[];

interface DietChoiceProps {
  label: string;
  /** What the row for no diet is called */
  noneLabel: string;
  value: Diet | null;
  onChange: (diet: Diet | null) => void;
}

export const DietChoice: FC<DietChoiceProps> = ({ label, noneLabel, value, onChange }) => {
  const { t } = useTranslation("common");
  return (
    <ChoiceList<Diet | typeof NONE>
      label={label}
      options={[{ id: NONE, label: noneLabel }, ...order.map((id) => ({ id, label: dietName(id), description: t(`dietHints.${id}`) }))]}
      value={value ?? NONE}
      onChoose={(id) => onChange(id === NONE ? null : id)}
    />
  );
};
