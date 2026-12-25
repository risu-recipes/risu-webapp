import type { FC } from "react";
import type { RecipeVisibility } from "@/models/recipe";
import { recipeVisibilities } from "@risu/shared/recipe";
import { useTranslation } from "react-i18next";
import { SegmentedControl } from "@/components/fields/segmentedControl/segmentedControl";
import { useVisibilityHint } from "@/hooks/useVisibilityHint";

interface VisibilityControlProps {
  visibility: RecipeVisibility;
  onChange: (visibility: RecipeVisibility) => void;
}

/** Who can see the recipe: only the owner, their household, or everyone, with a line about the chosen one. */
export const VisibilityControl: FC<VisibilityControlProps> = ({ visibility, onChange }) => {
  const { t } = useTranslation(["editor", "common"]);
  const hintFor = useVisibilityHint();
  return (
    <div className="flex flex-col gap-2">
      <span className="field-label">{t("basics.visibility")}</span>
      <SegmentedControl
        label={t("basics.visibility")}
        value={visibility}
        onChange={onChange}
        options={recipeVisibilities.map((id) => ({ id, label: t(`common:visibility.${id}`) }))}
      />
      <p className="hint">{hintFor(visibility)}</p>
    </div>
  );
};
