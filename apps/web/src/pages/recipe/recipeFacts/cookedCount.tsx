import type { FC } from "react";
import type { Cooked } from "../../../hooks/useCooked";
import { Button, useOverlayState } from "@heroui/react";
import { ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { CookedHistorySheet } from "./cookedHistorySheet";

/**
 * How often the viewer's household cooked the recipe, at the end of the line of facts; nothing before the first time.
 * It opens the sheet that lists the entries and deletes the viewer's own. Logging one is in the ⋯ of the recipe.
 */
export const CookedCount: FC<{ cooked: Pick<Cooked, "events" | "remove"> }> = ({ cooked: { events, remove } }) => {
  const { t } = useTranslation("recipe");
  const history = useOverlayState();
  return (
    <>
      {events.length > 0 && (
        <span>
          <Button variant="ghost" aria-haspopup="dialog" onPress={history.open}>
            {t("cooked.count", { count: events.length })}
            <ChevronRight />
          </Button>
        </span>
      )}
      <CookedHistorySheet events={events} isOpen={history.isOpen} onOpenChange={history.setOpen} onRemove={remove} />
    </>
  );
};
