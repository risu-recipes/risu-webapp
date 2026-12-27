import type { DraggableAttributes, DraggableSyntheticListeners } from "@dnd-kit/core";
import type { FC, ReactNode } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { createContext, use, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { DragHandle } from "./dragHandle";

export interface SortableItemProps {
  id: string;
  name: string;
  as?: "div" | "li";
  className?: string;
  role?: string;
  children: (handle: ReactNode) => ReactNode;
}

interface HandleState {
  name: string;
  attributes: DraggableAttributes;
  listeners: DraggableSyntheticListeners;
  setActivatorRef: (element: HTMLElement | null) => void;
}

const HandleContext = createContext<HandleState | null>(null);

/** Read from context so it follows the drag inside a memoized row */
const ItemHandle: FC = () => {
  const state = use(HandleContext);
  return state && <DragHandle {...state} />;
};

export function SortableItem({ id, name, as: Tag = "div", className, role, children }: SortableItemProps) {
  const { t } = useTranslation();
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id,
    attributes: { roleDescription: t("reorder.roleDescription") },
  });
  const state = useMemo(() => ({ name, attributes, listeners, setActivatorRef: setActivatorNodeRef }), [name, attributes, listeners, setActivatorNodeRef]);
  // Stable element so a memoized row is not rerendered
  const handle = useMemo(() => <ItemHandle />, []);
  return (
    <Tag ref={setNodeRef as (element: HTMLElement | null) => void} style={{ transform: CSS.Translate.toString(transform), transition }} className={`sortable-item ${className ?? ""}`} role={role} data-dragging={isDragging || undefined}>
      <HandleContext value={state}>{children(handle)}</HandleContext>
    </Tag>
  );
}
