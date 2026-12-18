import type { FC } from "react";
import { Button } from "@heroui/react";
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
  isPending: boolean;
  onCooked: () => void;
  onClose: () => void;
}

/** The screen after the last step: log that it was cooked, or just close. */
export const CookDone: FC<CookDoneProps> = ({
  lastStepText,
  cookedCount,
  lastCookedAt,
  canLogCooked,
  isPending,
  onCooked,
  onClose,
}) => {
  const { t } = useTranslation("recipe");
  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 text-center">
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
      <div className="flex flex-col items-center gap-2">
        {canLogCooked && (
          <Button size="lg" variant="primary" fullWidth isPending={isPending} onPress={onCooked}>
            <Check />
            {t("cook.cookedIt")}
          </Button>
        )}
        <Button variant="ghost" onPress={onClose}>
          {t("cook.close")}
        </Button>
      </div>
    </>
  );
};
