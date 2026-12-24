import type { FC } from "react";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { MenuSheet } from "@/components/dialogs/menuSheet/menuSheet";

interface CollectionRowMenuProps {
  title: string;
  isFirst: boolean;
  isLast: boolean;
  onMove: (direction: "up" | "down") => void;
  onRemove: () => void;
}

/** The ⋯ of a recipe row in the owner's collection: reorder and remove. */
export const CollectionRowMenu: FC<CollectionRowMenuProps> = ({ title, isFirst, isLast, onMove, onRemove }) => {
  const { t } = useTranslation("community");
  return (
    <MenuSheet
      label={t("collection.rowMenu.options", { title })}
      title={title}
      size="sm"
      items={[
        { id: "up", title: t("collection.rowMenu.moveUp"), icon: <ArrowUp />, isDisabled: isFirst, onPress: () => onMove("up") },
        { id: "down", title: t("collection.rowMenu.moveDown"), icon: <ArrowDown />, isDisabled: isLast, onPress: () => onMove("down") },
        { id: "remove", title: t("collection.rowMenu.remove"), icon: <Trash2 />, isDanger: true, onPress: onRemove },
      ]}
    />
  );
};
