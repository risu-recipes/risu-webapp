import type { FC } from "react";
import type { PickedFile } from "./usePickedFiles";
import { Button, Card } from "@heroui/react";
import { FileText, X } from "lucide-react";
import { useTranslation } from "react-i18next";

interface PickedFileGridProps {
  files: PickedFile[];
  onRemove: (id: string) => void;
}

export const PickedFileGrid: FC<PickedFileGridProps> = ({ files, onRemove }) => {
  const { t } = useTranslation("ai");
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {files.map(({ id, file, previewUrl }, index) => (
        <li key={id} className="relative">
          {previewUrl
            ? <img src={previewUrl} alt={t("form.page", { number: index + 1 })} className="rounded-card aspect-[3/4] w-full object-cover" />
            : (
                <Card className="aspect-[3/4] items-center justify-center gap-2">
                  <FileText className="text-muted size-8" aria-hidden />
                  <p className="hint w-full truncate text-center">{file.name}</p>
                </Card>
              )}
          <Button isIconOnly size="sm" variant="secondary" className="absolute end-2 bottom-2" aria-label={t("form.removePage", { number: index + 1 })} onPress={() => onRemove(id)}>
            <X />
          </Button>
        </li>
      ))}
    </ul>
  );
};
