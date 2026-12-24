import type { PicturePosition } from "@risu/shared/image";
import type { KeyboardEvent, PointerEvent, RefObject } from "react";
import { useRef, useState } from "react";
import { movedPosition, nudgedPosition, roundedPosition } from "@/utils/photos/picturePosition";

interface PositionDragInput {
  position: PicturePosition;
  frameRef: RefObject<HTMLElement | null>;
  pictureRef: RefObject<HTMLImageElement | null>;
  previewRef: RefObject<HTMLElement | null>;
  onChange: (position: PicturePosition) => void;
}

const sizeOf = (element: HTMLElement) => ({ width: element.clientWidth, height: element.clientHeight });

/** Moves a picture in its frame with a finger, the mouse or the arrow keys. Reports a drag when it ends, `shown` follows it meanwhile. */
export function usePositionDrag({ position, frameRef, pictureRef, previewRef, onChange }: PositionDragInput) {
  const [dragged, setDragged] = useState<PicturePosition | null>(null);
  const startRef = useRef<{ pointerId: number; x: number; y: number } | null>(null);

  const at = (event: PointerEvent): PicturePosition => {
    const start = startRef.current;
    const [frame, picture, preview] = [frameRef.current, pictureRef.current, previewRef.current];
    // Without a size the picture has not loaded yet
    if (!start || !frame || !preview || !picture?.naturalWidth) return position;
    return movedPosition(
      position,
      { x: event.clientX - start.x, y: event.clientY - start.y },
      { picture: { width: picture.naturalWidth, height: picture.naturalHeight }, frame: sizeOf(frame), preview: sizeOf(preview) }
    );
  };
  const isOther = (event: PointerEvent) => startRef.current?.pointerId !== event.pointerId;
  const stop = () => {
    startRef.current = null;
    setDragged(null);
  };

  return {
    shown: dragged ?? position,
    isDragging: dragged !== null,
    handlers: {
      onPointerDown: (event: PointerEvent) => {
        if (event.button !== 0 || startRef.current) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        startRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
      },
      onPointerMove: (event: PointerEvent) => {
        if (!isOther(event)) setDragged(at(event));
      },
      onPointerUp: (event: PointerEvent) => {
        if (isOther(event)) return;
        onChange(roundedPosition(at(event)));
        stop();
      },
      onPointerCancel: (event: PointerEvent) => {
        if (!isOther(event)) stop();
      },
      onKeyDown: (event: KeyboardEvent) => {
        // Alt or Cmd with an arrow goes back in the browser
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        const next = nudgedPosition(position, event.key);
        if (!next) return;
        // The arrow keys would scroll the page
        event.preventDefault();
        onChange(next);
      },
    },
  };
}
