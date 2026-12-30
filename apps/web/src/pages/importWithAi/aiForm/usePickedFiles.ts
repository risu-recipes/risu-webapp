import { toast } from "@heroui/react";
import { aiImportLimits } from "@risu/shared/ai";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { generateId } from "@/utils/idUtils";
import { isPdf } from "./filesToSend";

export interface PickedFile {
  id: string;
  file: File;
  /** Undefined for a PDF */
  previewUrl?: string;
}

export function usePickedFiles() {
  const { t } = useTranslation("ai");
  const [files, setFiles] = useState<PickedFile[]>([]);
  const filesRef = useRef(files);
  filesRef.current = files;
  useEffect(() => () => filesRef.current.forEach(({ previewUrl }) => previewUrl && URL.revokeObjectURL(previewUrl)), []);

  const add = (picked: File[]) => {
    const room = aiImportLimits.files - files.length;
    if (picked.length > room) toast.danger(t("form.tooMany", { max: aiImportLimits.files }));
    const added = picked.slice(0, room).map((file) => ({ id: generateId(), file, previewUrl: isPdf(file) ? undefined : URL.createObjectURL(file) }));
    setFiles([...files, ...added]);
  };

  const remove = (id: string) => {
    const previewUrl = files.find((file) => file.id === id)?.previewUrl;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFiles(files.filter((file) => file.id !== id));
  };

  const clear = () => {
    files.forEach(({ previewUrl }) => previewUrl && URL.revokeObjectURL(previewUrl));
    setFiles([]);
  };

  return { files, add, remove, clear };
}

export type PickedFiles = ReturnType<typeof usePickedFiles>;
