import type { FC } from "react";
import { Button } from "@heroui/react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";

interface CookControlsProps {
  isFirst: boolean;
  isLast: boolean;
  onPrevious: () => void;
  onNext: () => void;
}

/** The swipe hint and the back and next buttons under a step */
export const CookControls: FC<CookControlsProps> = ({ isFirst, isLast, onPrevious, onNext }) => {
  const { t } = useTranslation("recipe");

  return (
    <>
      <p className="text-muted mb-3 text-center text-xs">
        {t("cook.swipeHint")}
      </p>
      <div className="flex gap-2.5">
        <Button
          isIconOnly
          size="lg"
          variant="outline"
          aria-label={t("cook.previous")}
          isDisabled={isFirst}
          onPress={onPrevious}
        >
          <ChevronLeft />
        </Button>
        <Button size="lg" variant="primary" fullWidth onPress={onNext}>
          {isLast ? t("cook.finish") : t("cook.next")}
          <ChevronRight />
        </Button>
      </div>
    </>
  );
};
