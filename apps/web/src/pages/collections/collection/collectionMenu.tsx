import type { FC, RefObject } from "react";
import { BookmarkX, Flag, ListChecks, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { MenuSheet } from "@/components/dialogs/menuSheet/menuSheet";

interface CollectionMenuProps {
  /** Title of the sheet */
  name: string;
  buttonRef: RefObject<HTMLButtonElement | null>;
  /** Each row shows only when it can be done: nothing to select in an empty collection, only a saved one can be removed, only the owner deletes */
  onSelect?: () => void;
  onUnsave?: () => void;
  onReport?: () => void;
  onDelete?: () => void;
}

/** The ⋯ in the top bar of a collection */
export const CollectionMenu: FC<CollectionMenuProps> = ({ name, buttonRef, onSelect, onUnsave, onReport, onDelete }) => {
  const { t } = useTranslation(["community", "selection"]);
  const items = [
    ...(onSelect ? [{ id: "select", title: t("selection:start"), icon: <ListChecks />, onPress: onSelect }] : []),
    ...(onUnsave ? [{ id: "unsave", title: t("community:collection.unsave"), icon: <BookmarkX />, isDanger: true, onPress: onUnsave }] : []),
    ...(onReport ? [{ id: "report", title: t("community:collection.report"), icon: <Flag />, isDanger: true, opensMore: true, onPress: onReport }] : []),
    ...(onDelete ? [{ id: "delete", title: t("community:collection.delete"), icon: <Trash2 />, isDanger: true, onPress: onDelete }] : []),
  ];
  if (items.length === 0) return null;
  return <MenuSheet label={t("community:collection.options")} title={name} buttonRef={buttonRef} items={items} />;
};
