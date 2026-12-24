import type { FC } from "react";
import { Button } from "@heroui/react";
import { Ellipsis, X } from "lucide-react";
import { useTranslation } from "react-i18next";

interface CookHeaderProps {
  /** 1-based number of the step shown, and how many there are. */
  current: number;
  total: number;
  /** Opens the menu (all ingredients, a timer for the step, keep the screen on); left out when it would be empty */
  onMenu?: () => void;
  onClose: () => void;
}

/** Close, where we are, and the menu. */
export const CookHeader: FC<CookHeaderProps> = ({ current, total, onMenu, onClose }) => {
  const { t } = useTranslation("recipe");
  return (
    // Equal side columns keep the step count centred, whether or not the menu is there
    <header className="grid h-11 grid-cols-[1fr_auto_1fr] items-center gap-2">
      <span className="flex">
        <Button isIconOnly variant="ghost" aria-label={t("cook.leave")} onPress={onClose}>
          <X />
        </Button>
      </span>
      <span className="hint font-semibold">{t("cook.stepOf", { current, total })}</span>
      <span className="flex justify-end">
        {onMenu && (
          <Button isIconOnly variant="ghost" aria-label={t("cook.more")} onPress={onMenu}>
            <Ellipsis />
          </Button>
        )}
      </span>
    </header>
  );
};
