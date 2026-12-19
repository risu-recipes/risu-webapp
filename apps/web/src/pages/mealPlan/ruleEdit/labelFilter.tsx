import type { Label as RecipeLabel } from "@risu/shared/label";
import type { RuleInput } from "@risu/shared/mealPlan";
import type { FC, Key } from "react";
import { Label, ListBox, Select } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { SegmentedControl } from "../../../components/segmentedControl/segmentedControl";
import { sortLabels } from "../../../utils/recipeUtils/sortLabels";

const ANY = "any";

interface LabelFilterProps {
  labels: RecipeLabel[];
  labelId: string | null;
  labelScope: RuleInput["labelScope"];
  /** The household's name when the plan is shared; the choice of whose labels count only matters then */
  householdName: string | null;
  /** Set when another member created the rule: "only mine" then reads as their name */
  creator?: { name: string | null };
  onChange: (patch: { labelId?: string | null; labelScope?: RuleInput["labelScope"] }) => void;
}

/** Only recipes with a label, and whose labels count (anyone in the household, or only mine). */
export const LabelFilter: FC<LabelFilterProps> = ({ labels, labelId, labelScope, householdName, creator, onChange }) => {
  const { t } = useTranslation("mealPlan");
  return (
    <div className="flex flex-col gap-3">
      <Select value={labelId ?? ANY} onChange={(key: Key | null) => key !== null && onChange({ labelId: key === ANY ? null : String(key) })}>
        <Label>{t("rules.form.label")}</Label>
        <Select.Trigger>
          <Select.Value />
          <Select.Indicator />
        </Select.Trigger>
        <Select.Popover>
          <ListBox>
            <ListBox.Item id={ANY} textValue={t("rules.form.anyLabel")}>
              {t("rules.form.anyLabel")}
              <ListBox.ItemIndicator />
            </ListBox.Item>
            {sortLabels(labels).map((label) => (
              <ListBox.Item key={label.id} id={label.id} textValue={label.text}>
                {label.text}
                <ListBox.ItemIndicator />
              </ListBox.Item>
            ))}
          </ListBox>
        </Select.Popover>
      </Select>
      {householdName !== null && (
        <div className="flex flex-col gap-2">
          <p className="section-label">{t("rules.form.whoseLabels")}</p>
          <SegmentedControl
            label={t("rules.form.whoseLabels")}
            isDisabled={labelId === null}
            value={labelScope}
            onChange={(scope) => onChange({ labelScope: scope })}
            options={[
              { id: "household", label: t("rules.form.anyoneIn", { name: householdName }) },
              { id: "mine", label: creator ? t("rules.form.onlyPerson", { name: creator.name ?? t("rules.form.formerMember") }) : t("rules.form.onlyMine") },
            ]}
          />
          <p className="hint">{t("rules.form.whoseLabelsHint")}</p>
        </div>
      )}
    </div>
  );
};
