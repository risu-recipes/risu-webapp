import type { FC } from "react";
import { Button, Card } from "@heroui/react";
import { FileArchive } from "lucide-react";
import { FileTrigger } from "react-aria-components";
import { useTranslation } from "react-i18next";

interface FileCardProps {
  name: string;
  /** What is in it and how large, or only the size */
  detail: string;
  /** Picks another file; without it the card has no Change button (while importing) */
  onChange?: (file: File) => void;
}

/** The chosen file: its name, what it is, and a button to choose another one. */
export const FileCard: FC<FileCardProps> = ({ name, detail, onChange }) => {
  const { t } = useTranslation("settings");
  return (
    <Card className="flex-row items-center gap-3">
      <FileArchive className="text-accent size-6 shrink-0" aria-hidden />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="font-semibold break-words">{name}</span>
        <span className="hint">{detail}</span>
      </div>
      {onChange && (
        <FileTrigger onSelect={(files) => {
          const file = files?.[0];
          if (file) onChange(file);
        }}
        >
          <Button variant="outline" size="sm">{t("fileImport.change")}</Button>
        </FileTrigger>
      )}
    </Card>
  );
};
