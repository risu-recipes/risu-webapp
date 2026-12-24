import type { DraggableAttributes, DraggableSyntheticListeners } from "@dnd-kit/core";
import type { FC } from "react";
import { GripVertical } from "lucide-react";
import { useTranslation } from "react-i18next";

interface DragHandleProps {
  /** What the row is called, for the handle's name */
  name: string;
  attributes: DraggableAttributes;
  listeners: DraggableSyntheticListeners;
  setActivatorRef: (element: HTMLElement | null) => void;
}

/** The grip that starts a drag; only it listens, so the rest of the row scrolls and taps as usual. */
export const DragHandle: FC<DragHandleProps> = ({ name, attributes, listeners, setActivatorRef }) => {
  const { t } = useTranslation();
  return (
    <button type="button" ref={setActivatorRef} className="drag-handle" aria-label={t("reorder.handle", { name })} {...attributes} {...listeners}>
      <GripVertical aria-hidden />
    </button>
  );
};
