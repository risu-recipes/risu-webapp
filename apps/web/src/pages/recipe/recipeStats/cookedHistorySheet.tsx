import type { CookedEvent } from "@risu/shared/recipe";
import type { FC } from "react";
import { Button } from "@heroui/react";
import { Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { ResponsiveDialog } from "../../../components/responsiveDialog/responsiveDialog";
import { profilePath } from "../../../utils/profile/profilePath";
import { formatCookedDateTime } from "../../../utils/recipeUtils/cooked";

interface CookedHistorySheetProps {
  /** Every entry, in any order */
  events: CookedEvent[];
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  /** Deletes one of the viewer's own entries */
  onRemove: (event: CookedEvent) => Promise<boolean>;
}

/** Sheet behind the cooked tile: every time the recipe was cooked, newest first, who did it, and a delete for the viewer's own entries. */
export const CookedHistorySheet: FC<CookedHistorySheetProps> = ({ events, isOpen, onOpenChange, onRemove }) => {
  const { t } = useTranslation("recipe");
  const sorted = events.toSorted((a, b) => Date.parse(b.cookedAt) - Date.parse(a.cookedAt));
  return (
    <ResponsiveDialog isOpen={isOpen} onOpenChange={onOpenChange} title={t("cooked.history.title")}>
      <ResponsiveDialog.Body className="flex flex-col gap-3">
        {sorted.length === 0 ? (
          <p className="hint">{t("cooked.never")}</p>
        ) : (
          <ul className="border-border bg-surface rounded-card divide-border divide-y border" aria-label={t("cooked.history.title")}>
            {sorted.map((event) => {
              const date = formatCookedDateTime(event.cookedAt);
              const path = event.username ? profilePath({ id: event.userId, username: event.username }) : null;
              return (
                <li key={event.id} className="flex items-center gap-3 px-4 py-2">
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="row-title">{date}</span>
                    <span className="hint truncate">
                      {event.own ? t("cooked.history.you") : path ? <Link to={path} className="text-link">{event.userName}</Link> : event.userName}
                    </span>
                  </div>
                  {event.own && (
                    <Button isIconOnly variant="ghost" size="sm" aria-label={t("cooked.history.remove", { date })} onPress={() => void onRemove(event)}>
                      <Trash2 />
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </ResponsiveDialog.Body>
    </ResponsiveDialog>
  );
};
