import type { FC } from "react";
import { Button, Dropdown, Separator } from "@heroui/react";
import { MoreHorizontal } from "lucide-react";
import { useTranslation } from "react-i18next";
import { getDisabledRowActions } from "../utils/editorInput";

interface RowMenuProps {
  index: number;
  count: number;
  onMove: (up: boolean) => void;
  onRemove: () => void;
  /** Optional "scales with servings" toggle (ingredients only). */
  scales?: { isOn: boolean; onToggle: () => void };
  /** Optional add/remove of a description (ingredients only). */
  description?: { hasOne: boolean; onToggle: () => void };
  /** Optional "Food: Red onion…" entry that opens the food sheet (ingredients only). */
  food?: { label: string; onOpen: () => void };
}

/** "More" menu of a list row: reorder, scaling, food, description and remove. */
export const RowMenu: FC<RowMenuProps> = ({
  index,
  count,
  onMove,
  onRemove,
  scales,
  description,
  food,
}) => {
  const { t } = useTranslation("editor");
  const disabledKeys = getDisabledRowActions(index, count);
  const descriptionLabel = description?.hasOne
    ? t("rowMenu.removeDescription")
    : t("rowMenu.addDescription");
  return (
    <Dropdown>
      <Button isIconOnly variant="ghost" size="sm" aria-label={t("rowMenu.options")}>
        <MoreHorizontal />
      </Button>
      <Dropdown.Popover>
        <Dropdown.Menu aria-label={t("rowMenu.options")} disabledKeys={disabledKeys}>
          {scales && (
            <>
              <Dropdown.Section
                aria-label={t("rowMenu.scaling")}
                selectionMode="multiple"
                selectedKeys={scales.isOn ? ["scales"] : []}
                onSelectionChange={scales.onToggle}
              >
                <Dropdown.Item id="scales" textValue={t("rowMenu.scales")}>
                  {t("rowMenu.scales")}
                  <Dropdown.ItemIndicator />
                </Dropdown.Item>
              </Dropdown.Section>
              <Separator />
            </>
          )}
          {food && (
            <>
              <Dropdown.Section aria-label={t("rowMenu.food")}>
                <Dropdown.Item id="food" textValue={food.label} onAction={food.onOpen}>
                  {food.label}
                </Dropdown.Item>
              </Dropdown.Section>
              <Separator />
            </>
          )}
          {description && (
            <>
              <Dropdown.Section aria-label={t("rowMenu.description")}>
                <Dropdown.Item
                  id="description"
                  textValue={descriptionLabel}
                  onAction={description.onToggle}
                >
                  {descriptionLabel}
                </Dropdown.Item>
              </Dropdown.Section>
              <Separator />
            </>
          )}
          <Dropdown.Section aria-label={t("rowMenu.actions")}>
            <Dropdown.Item id="up" textValue={t("rowMenu.moveUp")} onAction={() => onMove(true)}>
              {t("rowMenu.moveUp")}
            </Dropdown.Item>
            <Dropdown.Item id="down" textValue={t("rowMenu.moveDown")} onAction={() => onMove(false)}>
              {t("rowMenu.moveDown")}
            </Dropdown.Item>
            <Dropdown.Item id="remove" textValue={t("rowMenu.remove")} variant="danger" onAction={onRemove}>
              {t("rowMenu.remove")}
            </Dropdown.Item>
          </Dropdown.Section>
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  );
};
