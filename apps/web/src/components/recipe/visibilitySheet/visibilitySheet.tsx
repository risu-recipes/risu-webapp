import type { FC } from "react";
import type { RecipeVisibility } from "@/models/recipe";
import { recipeVisibilities } from "@risu/shared/recipe";
import { useTranslation } from "react-i18next";
import { ChoiceSheet } from "@/components/dialogs/choiceSheet/choiceSheet";
import { useVisibilityHint } from "@/hooks/useVisibilityHint";

interface VisibilitySheetProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  /** Null when several recipes differ */
  value: RecipeVisibility | null;
  description?: string;
  onChange: (visibility: RecipeVisibility) => void;
}

/** Who can see one or several own recipes, each choice with what it means here. */
export const VisibilitySheet: FC<VisibilitySheetProps> = ({ isOpen, ...props }) => {
  const { t } = useTranslation(["recipe", "common"]);
  const hintFor = useVisibilityHint(isOpen);
  return (
    <ChoiceSheet
      {...props}
      isOpen={isOpen}
      title={t("actions.visibility")}
      options={recipeVisibilities.map((id) => ({ id, label: t(`common:visibility.${id}`), description: hintFor(id) }))}
    />
  );
};
