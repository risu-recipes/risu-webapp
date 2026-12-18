import type { FC } from "react";
import { Button } from "@heroui/react";
import { RotateCcw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useRecipePage } from "../../../contexts/recipePageContext";
import { getStepCount } from "../../../utils/recipeUtils/recipeHelpers";

/** "3 of 12 done · Reset", shown once at least one step is done. */
export const ResetSteps: FC = () => {
  const { t } = useTranslation("recipe");
  const { recipe, progress } = useRecipePage();
  if (progress.done.length === 0) return null;

  return (
    <span className="hint flex items-center gap-2">
      {t("steps.progress", {
        done: progress.done.length,
        total: getStepCount(recipe),
      })}
      <Button size="sm" variant="ghost" onPress={progress.reset}>
        <RotateCcw />
        {t("steps.reset")}
      </Button>
    </span>
  );
};
