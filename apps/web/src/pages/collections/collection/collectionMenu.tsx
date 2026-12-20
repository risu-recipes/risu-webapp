import type { FC } from "react";
import { Button, Card, ListBox } from "@heroui/react";
import { MoreVertical, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "../../../components/responsiveDialog/responsiveDialog";
import { SettingsRow } from "../../../components/settingsRow/settingsRow";

interface CollectionMenuProps {
  /** Title of the sheet */
  name: string;
  onEdit: () => void;
  onDelete: () => void;
}

/** The ⋮ next to the owner's collection title; it opens a sheet like the recipe page's. */
export const CollectionMenu: FC<CollectionMenuProps> = ({ name, onEdit, onDelete }) => {
  const { t } = useTranslation("community");
  const [isOpen, setIsOpen] = useState(false);
  const choose = (action: () => void) => () => {
    setIsOpen(false);
    action();
  };
  return (
    <>
      <Button isIconOnly variant="secondary" aria-label={t("collection.options")} onPress={() => setIsOpen(true)}>
        <MoreVertical />
      </Button>
      <ResponsiveDialog isOpen={isOpen} onOpenChange={setIsOpen} title={name}>
        <ResponsiveDialog.Body>
          <Card className="list-card">
            <ListBox aria-label={t("collection.options")}>
              <SettingsRow id="edit" icon={<Pencil />} title={t("collection.edit")} onPress={choose(onEdit)} />
              <SettingsRow id="delete" variant="danger" icon={<Trash2 />} title={t("collection.delete")} onPress={choose(onDelete)} />
            </ListBox>
          </Card>
        </ResponsiveDialog.Body>
      </ResponsiveDialog>
    </>
  );
};
