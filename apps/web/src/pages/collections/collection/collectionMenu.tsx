import type { FC } from "react";
import { Button, Dropdown } from "@heroui/react";
import { MoreVertical } from "lucide-react";
import { useTranslation } from "react-i18next";

interface CollectionMenuProps {
  onEdit: () => void;
  onDelete: () => void;
}

/** The ⋮ next to the owner's collection title. */
export const CollectionMenu: FC<CollectionMenuProps> = ({ onEdit, onDelete }) => {
  const { t } = useTranslation("community");
  return (
    <Dropdown>
      <Button isIconOnly variant="secondary" aria-label={t("collection.options")}>
        <MoreVertical />
      </Button>
      <Dropdown.Popover>
        <Dropdown.Menu aria-label={t("collection.options")}>
          <Dropdown.Item id="edit" textValue={t("collection.edit")} onAction={onEdit}>
            {t("collection.edit")}
          </Dropdown.Item>
          <Dropdown.Item id="delete" textValue={t("collection.delete")} variant="danger" onAction={onDelete}>
            {t("collection.delete")}
          </Dropdown.Item>
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  );
};
