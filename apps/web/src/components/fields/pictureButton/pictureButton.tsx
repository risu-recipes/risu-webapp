import type { FC } from "react";
import { Button } from "@heroui/react";
import { Camera, ImageUp, Trash2 } from "lucide-react";
import { useRef } from "react";
import { MenuSheet } from "@/components/dialogs/menuSheet/menuSheet";
import { PictureInput } from "../pictureInput/pictureInput";

interface PictureButtonProps {
  /** There is an own picture, which can be removed too */
  hasPicture: boolean;
  /** A picked picture is still being made smaller */
  isPending: boolean;
  texts: { add: string; change: string; changeLabel: string; choose: string; remove: string };
  onPick: (file: File) => void;
  onRemove: () => void;
}

/** The one button on a picture: it picks the first one at once, and opens a sheet to choose another or remove it when there is one. Its parent is `relative`. */
export const PictureButton: FC<PictureButtonProps> = ({ hasPicture, isPending, texts, onPick, onRemove }) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const choose = () => fileRef.current?.click();
  return (
    <>
      <PictureInput ref={fileRef} onPick={onPick} />
      {hasPicture
        ? (
            <MenuSheet
              label={texts.changeLabel}
              title={texts.changeLabel}
              trigger={(open) => (
                <Button className="photo-change" size="sm" variant="secondary" isPending={isPending} aria-label={texts.changeLabel} onPress={open}>
                  <Camera />
                  {texts.change}
                </Button>
              )}
              items={[
                { id: "choose", title: texts.choose, icon: <ImageUp />, onPress: choose },
                { id: "remove", title: texts.remove, icon: <Trash2 />, isDanger: true, onPress: onRemove },
              ]}
            />
          )
        : (
            <Button className="photo-change" size="sm" variant="secondary" isPending={isPending} onPress={choose}>
              <Camera />
              {texts.add}
            </Button>
          )}
    </>
  );
};
