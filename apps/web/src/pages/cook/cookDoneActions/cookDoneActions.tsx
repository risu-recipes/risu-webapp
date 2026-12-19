import type { FC } from "react";
import { Button } from "@heroui/react";
import { Check, ChevronLeft } from "lucide-react";
import { useTranslation } from "react-i18next";

interface CookDoneActionsProps {
  /** Without an account there is nothing to log. */
  canLogCooked: boolean;
  isPending: boolean;
  onPrevious: () => void;
  onCooked: () => void;
  onClose: () => void;
}

/** Below the finished page: back to the last step, log that it was cooked, or just close. */
export const CookDoneActions: FC<CookDoneActionsProps> = ({
  canLogCooked,
  isPending,
  onPrevious,
  onCooked,
  onClose,
}) => {
  const { t } = useTranslation("recipe");
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="flex w-full gap-2.5">
        <Button isIconOnly size="lg" variant="outline" aria-label={t("cook.previous")} onPress={onPrevious}>
          <ChevronLeft />
        </Button>
        {canLogCooked
          ? (
              <Button size="lg" variant="primary" fullWidth isPending={isPending} onPress={onCooked}>
                <Check />
                {t("cook.cookedIt")}
              </Button>
            )
          : (
              <Button size="lg" variant="primary" fullWidth onPress={onClose}>
                {t("cook.close")}
              </Button>
            )}
      </div>
      {canLogCooked && (
        <Button variant="ghost" onPress={onClose}>
          {t("cook.close")}
        </Button>
      )}
    </div>
  );
};
