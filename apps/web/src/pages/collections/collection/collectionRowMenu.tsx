import type { FC } from "react";
import { Button, Dropdown } from "@heroui/react";
import { MoreVertical } from "lucide-react";
import { useTranslation } from "react-i18next";

interface CollectionRowMenuProps {
  title: string;
  isFirst: boolean;
  isLast: boolean;
  onMove: (direction: "up" | "down") => void;
  onRemove: () => void;
}

/** The ⋮ of a recipe row in the owner's collection: reorder and remove. */
export const CollectionRowMenu: FC<CollectionRowMenuProps> = ({ title, isFirst, isLast, onMove, onRemove }) => {
  const { t } = useTranslation("community");
  const label = t("collection.rowMenu.options", { title });
  const disabledKeys = [...(isFirst ? ["up"] : []), ...(isLast ? ["down"] : [])];
  return (
    <Dropdown>
      <Button isIconOnly variant="ghost" size="sm" aria-label={label}>
        <MoreVertical />
      </Button>
      <Dropdown.Popover>
        <Dropdown.Menu aria-label={label} disabledKeys={disabledKeys}>
          <Dropdown.Item id="up" textValue={t("collection.rowMenu.moveUp")} onAction={() => onMove("up")}>
            {t("collection.rowMenu.moveUp")}
          </Dropdown.Item>
          <Dropdown.Item id="down" textValue={t("collection.rowMenu.moveDown")} onAction={() => onMove("down")}>
            {t("collection.rowMenu.moveDown")}
          </Dropdown.Item>
          <Dropdown.Item id="remove" textValue={t("collection.rowMenu.remove")} variant="danger" onAction={onRemove}>
            {t("collection.rowMenu.remove")}
          </Dropdown.Item>
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  );
};
