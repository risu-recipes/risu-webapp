import type { FC } from "react";
import { Button } from "@heroui/react";
import { X } from "lucide-react";
import { useTranslation } from "react-i18next";

export const UnavailableEntryRow: FC<{ onRemove: () => void }> = ({ onRemove }) => {
  const { t } = useTranslation("community");
  return (
    <li className="flex items-center gap-3 p-3">
      <p className="hint min-w-0 flex-1 px-1">{t("collection.unavailableEntry")}</p>
      <Button isIconOnly variant="ghost" size="sm" aria-label={t("collection.removeUnavailable")} onPress={onRemove}>
        <X />
      </Button>
    </li>
  );
};
