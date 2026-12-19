import type { FC } from "react";
import { Check } from "lucide-react";
import { useTranslation } from "react-i18next";
import { formatCookedDate } from "../../../utils/recipeUtils/cooked";

interface CookDoneProps {
  /** What the last step said. */
  lastStepText: string;
  /** How often the viewer's household cooked it before, and when last (ISO time). */
  cookedCount: number;
  lastCookedAt: string | null;
  /** Without an account there is nothing to log. */
  canLogCooked: boolean;
}

/** The page after the last step. Its buttons are in `CookDoneActions`. */
export const CookDone: FC<CookDoneProps> = ({
  lastStepText,
  cookedCount,
  lastCookedAt,
  canLogCooked,
}) => {
  const { t } = useTranslation("recipe");
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-4 text-center">
      <span className="cook-done-icon">
        <Check className="size-8" />
      </span>
      <h1 className="hero-title">{t("cook.doneTitle")}</h1>
      <p className="text-xl">{lastStepText}</p>
      {canLogCooked && (
        <p className="hint">
          {cookedCount > 0 && lastCookedAt
            ? t("cook.cookedTimes", { count: cookedCount, date: formatCookedDate(lastCookedAt) })
            : t("cook.neverCooked")}
        </p>
      )}
    </div>
  );
};
