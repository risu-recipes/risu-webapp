import type { ComponentProps, FC } from "react";
import type { MenuSheetItem } from "@/components/dialogs/menuSheet/menuSheet";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { MenuSheet } from "@/components/dialogs/menuSheet/menuSheet";
import { getDisabledMoves } from "../utils/editorInput";

interface RowMenuProps {
  /** What the menu belongs to ("Step 2", "Curry"), for the button's name and the sheet's title */
  name: string;
  index: number;
  count: number;
  onMove: (up: boolean) => void;
  removeLabel: string;
  /** Left out where the row has to stay (the only group) */
  onRemove?: () => void;
  /** What else can be done with the row, listed first */
  actions: MenuSheetItem[];
  /** A title before the ⋯ that opens the menu as well */
  beforeButton?: ComponentProps<typeof MenuSheet>["beforeButton"];
}

/** The ⋯ of a step or a group: its own actions, move up and down (when there are several), delete. */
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
