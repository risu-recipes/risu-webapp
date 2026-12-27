import type { ComponentProps, FC } from "react";
import type { MenuSheetItem } from "@/components/dialogs/menuSheet/menuSheet";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { MenuSheet } from "@/components/dialogs/menuSheet/menuSheet";
import { getDisabledMoves } from "../utils/editorInput";

interface RowMenuProps {
  /** e.g. "Step 2", "Curry"; used in button name and sheet title */
  name: string;
  index: number;
  count: number;
  onMove: (up: boolean) => void;
  removeLabel: string;
  /** Unset where the row must stay (the only group) */
  onRemove?: () => void;
  /** Other actions of the row, listed before Remove */
  actions: MenuSheetItem[];
  /** A title before the ⋯ that also opens the menu */
  beforeButton?: ComponentProps<typeof MenuSheet>["beforeButton"];
}

export const RowMenu: FC<RowMenuProps> = ({ name, index, count, onMove, removeLabel, onRemove, actions, beforeButton }) => {
  const { t } = useTranslation("editor");
  const disabled = getDisabledMoves(index, count);
  const moves: MenuSheetItem[] = [
    { id: "up", title: t("rowMenu.moveUp"), icon: <ArrowUp />, isDisabled: disabled.includes("up"), onPress: () => onMove(true) },
    { id: "down", title: t("rowMenu.moveDown"), icon: <ArrowDown />, isDisabled: disabled.includes("down"), onPress: () => onMove(false) },
  ];
  return (
    <MenuSheet
      label={t("rowMenu.options", { name })}
      title={name}
      items={[
        ...actions,
        ...(count > 1 ? moves : []),
        ...(onRemove ? [{ id: "remove", title: removeLabel, icon: <Trash2 />, isDanger: true, onPress: onRemove }] : []),
      ]}
      beforeButton={beforeButton}
    />
  );
};
