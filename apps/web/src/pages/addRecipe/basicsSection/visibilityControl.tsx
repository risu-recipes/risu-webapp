import type { FC } from "react";
import type { RecipeVisibility } from "../../../models/recipe";
import { recipeVisibilities } from "@risu/shared/recipe";
import { useTranslation } from "react-i18next";
import { SegmentedControl } from "../../../components/segmentedControl/segmentedControl";

interface VisibilityControlProps {
  visibility: RecipeVisibility;
  onChange: (visibility: RecipeVisibility) => void;
}

/** Who can see the recipe: only the owner, their household, or everyone. */
export const VisibilityControl: FC<VisibilityControlProps> = ({ visibility, onChange }) => {
  const { t } = useTranslation(["editor", "common"]);
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium">{t("basics.visibility")}</span>
      <SegmentedControl
        label={t("basics.visibility")}
        value={visibility}
        onChange={onChange}
        options={recipeVisibilities.map((id) => ({ id, label: t(`common:visibility.${id}`) }))}
      />
      <p className="hint">{t("basics.visibilityHint")}</p>
    </div>
  );
};
