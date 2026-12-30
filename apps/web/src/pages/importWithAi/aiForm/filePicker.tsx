import type { ChangeEvent, FC } from "react";
import type { PickedFiles } from "./usePickedFiles";
import { Button, Card, ListBox } from "@heroui/react";
import { Camera, FileText, Plus } from "lucide-react";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { SettingsRow } from "@/components/lists/settingsRow/settingsRow";
import { PickedFileGrid } from "./pickedFileGrid";

interface FilePickerProps {
  picked: PickedFiles;
  readsPdf: boolean;
}

export const FilePicker: FC<FilePickerProps> = ({ picked, readsPdf }) => {
  const { t } = useTranslation("ai");
  const cameraRef = useRef<HTMLInputElement>(null);
  const filesRef = useRef<HTMLInputElement>(null);
  const chooseLabel = t(readsPdf ? "form.choosePhotosOrPdf" : "form.choosePhotos");

  const pick = (event: ChangeEvent<HTMLInputElement>) => {
    const files = [...(event.target.files ?? [])];
    // So that picking the same file again counts as a change
    event.target.value = "";
    if (files.length > 0) picked.add(files);
  };

  return (
    <>
      {picked.files.length > 0 ? (
        <>
          <PickedFileGrid files={picked.files} onRemove={picked.remove} />
          <Button variant="secondary" fullWidth onPress={() => filesRef.current?.click()}>
            <Plus />
            {t("form.addPage")}
          </Button>
        </>
      ) : (
        <Card className="list-card">
          <ListBox aria-label={t("form.files")}>
            <SettingsRow id="camera" icon={<Camera />} title={t("form.takePhoto")} description={t("form.takePhotoHint")} onPress={() => cameraRef.current?.click()} />
            <SettingsRow id="files" icon={<FileText />} title={chooseLabel} onPress={() => filesRef.current?.click()} />
          </ListBox>
        </Card>
      )}
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden aria-label={t("form.takePhoto")} onChange={pick} />
      <input ref={filesRef} type="file" accept={readsPdf ? "image/*,application/pdf" : "image/*"} multiple hidden aria-label={chooseLabel} onChange={pick} />
    </>
  );
};
