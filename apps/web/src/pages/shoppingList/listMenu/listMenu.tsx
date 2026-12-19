import type { FC } from "react";
import { Button, Dropdown } from "@heroui/react";
import { MoreVertical } from "lucide-react";
import { useTranslation } from "react-i18next";

/** The ⋮ next to the page title: start over with an empty list (the removal toast can undo it). */
export const ListMenu: FC<{ onClear: () => void }> = ({ onClear }) => {
  const { t } = useTranslation("shopping");
  return (
    <Dropdown>
      <Button isIconOnly variant="secondary" aria-label={t("menu.label")}>
        <MoreVertical />
      </Button>
      <Dropdown.Popover>
        <Dropdown.Menu aria-label={t("menu.label")}>
          <Dropdown.Item id="clear" textValue={t("menu.clear")} variant="danger" onAction={onClear}>
            {t("menu.clear")}
          </Dropdown.Item>
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  );
};
