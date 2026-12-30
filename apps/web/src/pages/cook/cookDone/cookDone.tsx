import type { FC } from "react";
import { Check } from "lucide-react";
import { useTranslation } from "react-i18next";
import { formatCookedDate } from "./cooked";

interface CookDoneProps {
  cookedCount: number;
  lastCookedAt: string | null;
  /** Without an account there is nothing to log. */
  canLogCooked: boolean;
}

export const CookDone: FC<CookDoneProps> = ({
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
      <h2 className="hero-title">{t("cook.doneTitle")}</h2>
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
