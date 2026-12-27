import type { FC } from "react";
import type { Cooked } from "@/hooks/useCooked";
import { Button, useOverlayState } from "@heroui/react";
import { ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { CookedHistorySheet } from "./cookedHistorySheet";

/** The sheet deletes only the viewer's own entries; logging is in the recipe's ⋯ */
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
