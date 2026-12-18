import type { FC } from "react";
import { Button } from "@heroui/react";
import { ImagePlus, RefreshCw, Trash2 } from "lucide-react";
import { FileTrigger } from "react-aria-components";
import { useTranslation } from "react-i18next";

/** What the step rows need to show and change step pictures; the editor owns the state. */
export interface StepPictureControls {
  /** The picture a step shows now: a picked one, else the stored one. */
  srcFor: (stepId: string) => string | null;
  pick: (stepId: string, file: File) => void;
  remove: (stepId: string) => void;
}

interface StepPictureProps {
  src: string | null;
  stepNumber: number;
  onPick: (file: File) => void;
  onRemove: () => void;
}

/** A step's optional picture: add one, or see it with replace and remove. */
export const StepPicture: FC<StepPictureProps> = ({ src, stepNumber, onPick, onRemove }) => {
  const { t } = useTranslation("editor");
  const pick = (files: FileList | null) => {
    const file = files?.[0];
    if (file) onPick(file);
  };

  if (!src) {
    return (
      <FileTrigger acceptedFileTypes={["image/*"]} onSelect={pick}>
        <Button variant="ghost" size="sm" className="w-fit">
          <ImagePlus />
          {t("steps.addPicture")}
        </Button>
      </FileTrigger>
    );
  }

  return (
    <div className="flex items-center gap-3">
      <img src={src} alt={t("steps.pictureOf", { number: stepNumber })} className="step-picture-thumb" />
      <div className="flex flex-col items-start gap-1">
        <FileTrigger acceptedFileTypes={["image/*"]} onSelect={pick}>
          <Button variant="secondary" size="sm">
            <RefreshCw />
            {t("steps.replacePicture")}
          </Button>
        </FileTrigger>
        <Button variant="ghost" size="sm" className="text-danger" onPress={onRemove}>
          <Trash2 />
          {t("steps.removePicture")}
        </Button>
      </div>
    </div>
  );
};
