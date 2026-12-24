import type { FC } from "react";
import { Button } from "@heroui/react";
import { Bookmark } from "lucide-react";
import { useTranslation } from "react-i18next";

interface CollectionSaveButtonProps {
  isSaved: boolean;
  isPending: boolean;
  onSave: () => void;
  onUnsave: () => void;
}

/** Save or unsave someone else's public collection. */
export const CollectionSaveButton: FC<CollectionSaveButtonProps> = ({ isSaved, isPending, onSave, onUnsave }) => {
  const { t } = useTranslation("community");
  return (
    <Button fullWidth variant={isSaved ? "secondary" : "primary"} isPending={isPending} onPress={isSaved ? onUnsave : onSave}>
      <Bookmark className={isSaved ? "fill-current" : undefined} />
      {isSaved ? t("collection.saved") : t("collection.save")}
    </Button>
  );
};
