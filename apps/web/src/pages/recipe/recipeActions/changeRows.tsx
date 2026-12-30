import type { FC } from "react";
import type { Recipe } from "@/models/recipe";
import { BookCheck, Copy } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { SettingsRow } from "@/components/lists/settingsRow/settingsRow";
import { AiRow } from "./aiRow";

interface ChangeRowsProps {
  recipe: Recipe;
  hasAi: boolean;
  isDisabled: boolean;
  /** Closes the sheet first, then does the thing */
  then: (action: () => void) => () => void;
  onCopy: () => void;
}

/** Edit with AI and copy */
export const ChangeRows: FC<ChangeRowsProps> = ({ recipe, hasAi, isDisabled, then, onCopy }) => {
  const { t } = useTranslation("recipe");
  const navigate = useNavigate();
  return (
    <>
      {hasAi && <AiRow recipe={recipe} then={then} />}
      {recipe.myCopyId && <SettingsRow id="open-copy" icon={<BookCheck />} title={t("actions.openCopy")} onPress={then(() => void navigate(`/recipe/${recipe.myCopyId}`))} />}
      <SettingsRow id="copy" icon={<Copy />} title={t(recipe.myCopyId ? "actions.duplicateAgain" : "actions.duplicate")} hideChevron isDisabled={isDisabled} onPress={then(onCopy)} />
    </>
  );
};
