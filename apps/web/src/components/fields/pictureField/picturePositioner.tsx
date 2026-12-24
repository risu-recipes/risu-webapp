import type { PicturePosition } from "@risu/shared/image";
import type { FC } from "react";
import { Button } from "@heroui/react";
import { Move } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { objectPosition } from "@/utils/photos/picturePosition";
import { usePositionDrag } from "./usePositionDrag";

interface PicturePositionerProps {
  src: string;
  position: PicturePosition;
  shapes: { frame: string; preview: string };
  /** After each move, so saving the form in between keeps what is shown; Cancel goes back to the first one */
  onChange: (position: PicturePosition) => void;
  onClose: () => void;
}

/** Drag the picture inside its frame (or move it with the arrow keys) to choose which part shows, with a preview of it in lists. */
export const PicturePositioner: FC<PicturePositionerProps> = ({ src, position, shapes, onChange, onClose }) => {
  const { t } = useTranslation("common");
  const [initial] = useState(position);
  const frameRef = useRef<HTMLDivElement>(null);
  const pictureRef = useRef<HTMLImageElement>(null);
  const previewRef = useRef<HTMLImageElement>(null);
  const { shown, isDragging, handlers } = usePositionDrag({ position, frameRef, pictureRef, previewRef, onChange });
  // The button that was pressed to get here is gone
  useEffect(() => frameRef.current?.focus({ preventScroll: true }), []);

  const style = objectPosition(shown);
  const cancel = () => {
    onChange(initial);
    onClose();
  };
  const x = Math.round(shown.x);
  const y = Math.round(shown.y);
  return (
    <>
      <div
        ref={frameRef}
        role="slider"
        tabIndex={0}
        aria-label={t("adjustPicture.drag")}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={y}
        aria-valuetext={t("adjustPicture.position", { x, y })}
        className={`picture-frame ${shapes.frame}`}
        data-dragging={isDragging || undefined}
        {...handlers}
      >
        <img ref={pictureRef} src={src} alt="" draggable={false} className="photo size-full" style={style} />
        <span className="picture-frame__hint" aria-hidden>
          <Move />
          {t("adjustPicture.drag")}
        </span>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <img ref={previewRef} src={src} alt="" className={`photo rounded-control shrink-0 ${shapes.preview}`} style={style} />
        <span className="hint whitespace-nowrap">{t("adjustPicture.inLists")}</span>
        {/* On a line of their own where the screen is too narrow for all of it */}
        <div className="ms-auto flex gap-3">
          <Button variant="tertiary" onPress={cancel}>{t("actions.cancel")}</Button>
          <Button variant="primary" onPress={onClose}>{t("adjustPicture.done")}</Button>
        </div>
      </div>
    </>
  );
};
