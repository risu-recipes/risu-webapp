import type { FC } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { MenuSheet } from "@/components/dialogs/menuSheet/menuSheet";

interface CollectionMenuProps {
  /** Title of the sheet */
  name: string;
  onEdit: () => void;
  onDelete: () => void;
}

/** The ⋯ next to the owner's collection title */
export const CollectionMenu: FC<CollectionMenuProps> = ({ name, onEdit, onDelete }) => {
  const { t } = useTranslation("community");
  return (
    <MenuSheet
      label={t("collection.options")}
      title={name}
      items={[
        { id: "edit", title: t("collection.edit"), icon: <Pencil />, opensMore: true, onPress: onEdit },
        { id: "delete", title: t("collection.delete"), icon: <Trash2 />, isDanger: true, onPress: onDelete },
      ]}
    />
  );
};
