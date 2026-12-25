import type { FC } from "react";
import type { Recipe } from "@/models/recipe";
import { BookCheck, Copy } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { SettingsRow } from "@/components/lists/settingsRow/settingsRow";

interface CopyRowsProps {
  recipe: Recipe;
  isDisabled: boolean;
  /** Closes the sheet first, then does the thing */
  then: (action: () => void) => () => void;
  onCopy: () => void;
}

/** The rows of the recipe's sheet about copies: the way to the one the viewer has, and making one (or another one). */
export const CopyRows: FC<CopyRowsProps> = ({ recipe, isDisabled, then, onCopy }) => {
  const { t } = useTranslation("recipe");
  const navigate = useNavigate();
  return (
    <>
      {recipe.myCopyId && <SettingsRow id="open-copy" icon={<BookCheck />} title={t("actions.openCopy")} onPress={then(() => void navigate(`/recipe/${recipe.myCopyId}`))} />}
      <SettingsRow id="copy" icon={<Copy />} title={t(recipe.myCopyId ? "actions.duplicateAgain" : "actions.duplicate")} hideChevron isDisabled={isDisabled} onPress={then(onCopy)} />
    </>
  );
};
