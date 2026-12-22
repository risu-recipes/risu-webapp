import type { CookedEvent } from "@risu/shared/recipe";
import type { FC } from "react";
import { Button } from "@heroui/react";
import { Trash2 } from "lucide-react";
import { useRef } from "react";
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
  const listRef = useRef<HTMLUListElement>(null);
  // The pressed delete button goes away with its entry: focus moves to the next delete button, or to the dialog, so
  // the keyboard stays in the sheet (Escape still closes it)
  const remove = async (event: CookedEvent) => {
    const list = listRef.current;
    const dialog = list?.closest<HTMLElement>("[role=\"dialog\"]");
    const buttons = list ? [...list.querySelectorAll<HTMLElement>("button[data-remove]")] : [];
    const at = buttons.findIndex((button) => button.dataset.remove === event.id);
    if (!(await onRemove(event))) return;
    requestAnimationFrame(() => {
      const next = buttons.slice(at + 1).concat(buttons.slice(0, Math.max(at, 0)).reverse()).find((button) => button.isConnected);
      (next ?? dialog)?.focus();
    });
  };
  return (
    <ResponsiveDialog isOpen={isOpen} onOpenChange={onOpenChange} title={t("cooked.history.title")}>
      <ResponsiveDialog.Body className="flex flex-col gap-3">
        {sorted.length === 0 ? (
          <p className="hint">{t("cooked.never")}</p>
        ) : (
          <ul ref={listRef} className="border-border bg-surface rounded-card divide-border divide-y border" aria-label={t("cooked.history.title")}>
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
                    <Button isIconOnly variant="ghost" size="sm" aria-label={t("cooked.history.remove", { date })} data-remove={event.id} onPress={() => void remove(event)}>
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
