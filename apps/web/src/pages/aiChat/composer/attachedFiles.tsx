import type { FC } from "react";
import type { PickedFile } from "@/pages/importWithAi/aiForm/usePickedFiles";
import { Button } from "@heroui/react";
import { FileText, X } from "lucide-react";
import { useTranslation } from "react-i18next";

interface AttachedFilesProps {
  files: PickedFile[];
  onRemove: (id: string) => void;
}

export const AttachedFiles: FC<AttachedFilesProps> = ({ files, onRemove }) => {
  const { t } = useTranslation("ai");
  return (
    <ul className="scroll-row flex gap-2">
      {files.map(({ id, file, previewUrl }, index) => (
        <li key={id} className="chat-attachment shrink-0">
          {previewUrl
            ? <img src={previewUrl} alt={t("form.page", { number: index + 1 })} className="size-10 rounded-md object-cover" />
            : (
                <>
                  <FileText className="text-muted size-5" aria-hidden />
                  <span className="hint max-w-32 truncate">{file.name}</span>
                </>
              )}
          <Button isIconOnly size="sm" variant="ghost" aria-label={t("form.removePage", { number: index + 1 })} onPress={() => onRemove(id)}>
            <X />
          </Button>
        </li>
      ))}
    </ul>
  );
};
