import type { FC } from "react";
import { Button } from "@heroui/react";
import { Ellipsis, ListChecks, X } from "lucide-react";
import { useTranslation } from "react-i18next";

interface CookHeaderProps {
  /** 1-based number of the step shown, and how many there are. */
  current: number;
  total: number;
  /** Opens the list of all ingredients; recipes without ingredients have none. */
  onIngredients?: () => void;
  /** Opens the menu (a timer for the step, keep the screen on); left out when it would be empty */
  onMenu?: () => void;
  onClose: () => void;
}

/** Close, all ingredients, where we are, and the menu. */
export const CookHeader: FC<CookHeaderProps> = ({ current, total, onIngredients, onMenu, onClose }) => {
  const { t } = useTranslation("recipe");
  return (
    // Equal side columns keep the step count centred, whether or not the menu is there
    <header className="grid h-11 grid-cols-[1fr_auto_1fr] items-center gap-2">
      <span className="flex gap-1">
        <Button isIconOnly variant="ghost" aria-label={t("cook.leave")} onPress={onClose}>
          <X />
        </Button>
        {onIngredients && (
          <Button isIconOnly variant="ghost" aria-label={t("sections.ingredients")} onPress={onIngredients}>
            <ListChecks />
          </Button>
        )}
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
