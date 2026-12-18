import type { FC } from "react";
import { Button } from "@heroui/react";
import { Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";

interface UnavailableEntryRowProps {
  isDisabled: boolean;
  onRemove: () => void;
}

/** An entry the owner cannot open anymore (somebody else's recipe turned private or was deleted). */
export const UnavailableEntryRow: FC<UnavailableEntryRowProps> = ({ isDisabled, onRemove }) => {
  const { t } = useTranslation("community");
  return (
    <li className="flex items-center gap-3 p-3">
      <p className="hint flex-1">{t("collection.unavailableEntry")}</p>
      <Button isIconOnly variant="ghost" size="sm" aria-label={t("collection.rowMenu.remove")} isDisabled={isDisabled} onPress={onRemove}>
        <Trash2 />
      </Button>
    </li>
  );
};
