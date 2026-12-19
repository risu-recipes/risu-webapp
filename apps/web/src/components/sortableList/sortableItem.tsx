import type { ReactNode } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useTranslation } from "react-i18next";
import { DragHandle } from "./dragHandle";

export interface SortableItemProps {
  id: string;
  name: string;
  as?: "div" | "li";
  className?: string;
  role?: string;
  /** The row's content; place the handle where it should stand */
  children: (handle: ReactNode) => ReactNode;
}

/** One row of a `SortableList`: moves with the drag and hands its content the drag handle. */
export function SortableItem({ id, name, as: Tag = "div", className, role, children }: SortableItemProps) {
  const { t } = useTranslation();
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id,
    attributes: { roleDescription: t("reorder.roleDescription") },
  });
  const handle = <DragHandle name={name} attributes={attributes} listeners={listeners} setActivatorRef={setActivatorNodeRef} />;
  return (
    <Tag ref={setNodeRef as (element: HTMLElement | null) => void} style={{ transform: CSS.Translate.toString(transform), transition }} className={`sortable-item ${className ?? ""}`} role={role} data-dragging={isDragging || undefined}>
      {children(handle)}
    </Tag>
  );
}
