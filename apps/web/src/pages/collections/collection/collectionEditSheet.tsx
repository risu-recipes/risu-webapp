import type { Collection } from "@risu/shared/collection";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { CollectionFormSheet } from "../collectionForm/collectionFormSheet";

interface CollectionEditSheetProps {
  collection: Pick<Collection, "name" | "description">;
  isPending: boolean;
  onSubmit: (name: string, description: string) => Promise<boolean>;
  onClose: () => void;
}

export const CollectionEditSheet: FC<CollectionEditSheetProps> = ({ collection, isPending, onSubmit, onClose }) => {
  const { t } = useTranslation("community");
  return (
    <CollectionFormSheet
      title={t("collection.editSheet.title")}
      submitLabel={t("collection.editSheet.save")}
      initial={collection}
      isPending={isPending}
      onSubmit={({ name, description }) => onSubmit(name, description)}
      onClose={onClose}
    />
  );
};
