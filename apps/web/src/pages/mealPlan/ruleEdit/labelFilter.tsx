import type { Label as RecipeLabel } from "@risu/shared/label";
import type { RuleInput } from "@risu/shared/mealPlan";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { OptionSelect } from "@/components/fields/optionSelect/optionSelect";
import { SegmentedControl } from "@/components/fields/segmentedControl/segmentedControl";
import { labelVisual } from "@/utils/recipeUtils/labelVisual";
import { sortLabels } from "@/utils/recipeUtils/sortLabels";

const ANY = "any";

function labelOption({ id, text, color, icon }: RecipeLabel) {
  const visual = labelVisual(icon);
  return { id, label: text, icon: <span className="tick-icon" data-tint={color ?? "neutral"} aria-hidden><visual.icon /></span> };
}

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
      <OptionSelect
        label={t("rules.form.label")}
        options={[{ id: ANY, label: t("rules.form.anyLabel") }, ...sortLabels(labels).map(labelOption)]}
        value={labelId ?? ANY}
        onChange={(id) => onChange({ labelId: id === ANY ? null : id })}
      />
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
