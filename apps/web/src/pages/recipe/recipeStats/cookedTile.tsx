import type { FC } from "react";
import { Button, Surface, useOverlayState } from "@heroui/react";
import { Check, History } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useCooked } from "../../../hooks/useCooked";
import { useToastAction } from "../../../hooks/useToastAction";
import { cookedStats, formatCookedDate } from "../../../utils/recipeUtils/cooked";
import { CookedHistorySheet } from "./cookedHistorySheet";

interface CookedTileProps {
  recipeId: string;
}

/**
 * How often (and when last) the viewer's household cooked the recipe, with the button to log it now.
 * Once pressed, the button stays away for the rest of the day and "Cooked today" takes its place.
 * With entries, a history button opens the sheet that lists them and deletes the viewer's own.
 */
export const CookedTile: FC<CookedTileProps> = ({ recipeId }) => {
  const { t } = useTranslation("recipe");
  const { events, cookedNow, remove, pressedToday } = useCooked(recipeId, true);
  const history = useOverlayState();
  const { isPending, run } = useToastAction();
  const { count, lastCookedAt } = cookedStats(events);

  const historyButton = count > 0 && (
    <Button isIconOnly size="sm" variant="ghost" aria-label={t("cooked.history.open")} onPress={history.open}>
      <History />
    </Button>
  );
  const sheet = <CookedHistorySheet events={events} isOpen={history.isOpen} onOpenChange={history.setOpen} onRemove={remove} />;

  if (pressedToday) {
    return (
      <>
        <Surface className="stat-tile text-accent-ink flex items-center gap-3">
          <Check className="size-6 shrink-0" aria-hidden />
          <div className="flex min-w-0 flex-1 flex-col">
            <p className="text-base font-bold">{t("cooked.today")}</p>
            <p className="text-muted text-xs">{t("cooked.count", { count })}</p>
          </div>
          {historyButton}
        </Surface>
        {sheet}
      </>
    );
  }

  return (
    <>
      <Surface className="stat-tile flex items-center gap-2">
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="text-muted text-xs">{count > 0 ? t("cooked.count", { count }) : t("cooked.never")}</p>
          <p className="text-sm font-bold">{lastCookedAt ? formatCookedDate(lastCookedAt) : t("cooked.noDate")}</p>
        </div>
        {historyButton}
        <Button
          size="sm"
          variant="secondary"
          isPending={isPending}
          onPress={() => void run(cookedNow, { failure: t("cooked.failed") })}
        >
          <Check />
          {t("cooked.button")}
        </Button>
      </Surface>
      {sheet}
    </>
  );
};
