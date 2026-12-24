import type { FC, RefObject } from "react";
import { Button } from "@heroui/react";
import { Camera, ImageUp, Move, Trash2 } from "lucide-react";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { MenuSheet } from "@/components/dialogs/menuSheet/menuSheet";
import { PictureInput } from "../pictureInput/pictureInput";

interface PictureButtonsProps {
  /** There is an own picture, which can be adjusted and removed too */
  hasPicture: boolean;
  /** A picked picture is still being made smaller */
  isPending: boolean;
  texts: { add: string; change: string; changeLabel: string; choose: string; remove: string };
  onPick: (file: File) => void;
  onRemove: () => void;
  onAdjust: () => void;
  adjustRef: RefObject<HTMLButtonElement | null>;
}

/** On a picture: one button that picks the first one at once, or "Adjust" and one that opens a sheet to choose another or remove it. Their parent is `relative`. */
export const PictureButtons: FC<PictureButtonsProps> = ({ hasPicture, isPending, texts, onPick, onRemove, onAdjust, adjustRef }) => {
  const { t } = useTranslation("common");
  const fileRef = useRef<HTMLInputElement>(null);
  const choose = () => fileRef.current?.click();
  return (
    <div className="picture-buttons">
      <PictureInput ref={fileRef} onPick={onPick} />
      {hasPicture
        ? (
            <>
              <Button ref={adjustRef} size="sm" variant="secondary" isDisabled={isPending} aria-label={t("adjustPicture.buttonLabel")} onPress={onAdjust}>
                <Move />
                {t("adjustPicture.button")}
              </Button>
              <MenuSheet
                label={texts.changeLabel}
                title={texts.changeLabel}
                trigger={(open) => (
                  <Button size="sm" variant="secondary" isPending={isPending} aria-label={texts.changeLabel} onPress={open}>
                    <Camera />
                    {texts.change}
                  </Button>
                )}
                items={[
                  { id: "choose", title: texts.choose, icon: <ImageUp />, onPress: choose },
                  { id: "remove", title: texts.remove, icon: <Trash2 />, isDanger: true, onPress: onRemove },
                ]}
              />
            </>
          )
        : (
            <Button size="sm" variant="secondary" isPending={isPending} onPress={choose}>
              <Camera />
              {texts.add}
            </Button>
          )}
    </div>
  );
};
