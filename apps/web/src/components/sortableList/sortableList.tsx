import type { Announcements, DragEndEvent, UniqueIdentifier } from "@dnd-kit/core";
import type { ReactNode } from "react";
import type { SortableItemProps } from "./sortableItem";
import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { restrictToParentElement, restrictToVerticalAxis } from "@dnd-kit/modifiers";
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { moveTo } from "../../utils/listOps";
import { SortableItem } from "./sortableItem";

const MODIFIERS = [restrictToVerticalAxis, restrictToParentElement];

interface SortableListProps<T> {
  "items": T[];
  /** Stable and unique within the list */
  "getId": (item: T, index: number) => string;
  /** What a row is called, for the handle and the screen reader */
  "getName": (item: T, index: number) => string;
  /**
   * A drop: the row at `from` now belongs at index `to`. A save that takes a while returns its promise (resolving to
   * `false` when it failed): the row then stays where it was dropped until the new order arrives in `items`.
   */
  "onReorder": (from: number, to: number) => void | Promise<unknown>;
  "renderItem": (item: T, index: number, handle: ReactNode) => ReactNode;
  "as"?: "div" | "ul";
  "className"?: string;
  "role"?: string;
  "aria-label"?: string;
  "itemAs"?: SortableItemProps["as"];
  "itemClassName"?: string;
  "itemRole"?: string;
  /** Rows that stay where they are, after the sortable ones */
  "footer"?: ReactNode;
}

/**
 * A list whose rows are reordered by dragging their handle (pointer, touch or keyboard: Space to pick up, arrows, Space to
 * drop, Escape to cancel). A drop reports one move; the caller saves it.
 */
export function SortableList<T>({ items: savedItems, getId, getName, onReorder, renderItem, as: Tag = "div", className, role, "aria-label": ariaLabel, itemAs, itemClassName, itemRole, footer }: SortableListProps<T>) {
  const { t } = useTranslation();
  // A small distance so that a tap on the handle is not a drag
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const [dropped, setDropped] = useState<{ order: string[]; base: string } | null>(null);
  const savedIds = savedItems.map(getId);
  const savedKey = savedIds.join("\n");
  // The saved order arriving ends the wait
  if (dropped && dropped.base !== savedKey) setDropped(null);
  const isShowingDrop = dropped !== null && dropped.base === savedKey;
  const ids = isShowingDrop ? dropped.order : savedIds;
  const items = ids.map((id) => savedItems[savedIds.indexOf(id)] as T);

  const describe = (key: "reorder.pickedUp" | "reorder.movedOver" | "reorder.dropped" | "reorder.cancelled", active: UniqueIdentifier, at: UniqueIdentifier = active) => {
    const index = ids.indexOf(String(active));
    const name = index < 0 ? "" : getName(items[index] as T, index);
    return t(key, { name, position: ids.indexOf(String(at)) + 1, count: ids.length });
  };
  const announcements: Announcements = {
    onDragStart: ({ active }) => describe("reorder.pickedUp", active.id),
    onDragOver: ({ active, over }) => describe("reorder.movedOver", active.id, over?.id),
    onDragEnd: ({ active, over }) => describe("reorder.dropped", active.id, over?.id),
    onDragCancel: ({ active }) => describe("reorder.cancelled", active.id),
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id || isShowingDrop) return;
    const from = ids.indexOf(String(active.id));
    const to = ids.indexOf(String(over.id));
    if (from < 0 || to < 0) return;
    const saving = onReorder(from, to);
    if (!saving) return;
    setDropped({ order: moveTo(ids, from, to), base: savedKey });
    void saving.then((done) => done === false && setDropped(null), () => setDropped(null));
  };

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={MODIFIERS} onDragEnd={onDragEnd} accessibility={{ announcements, screenReaderInstructions: { draggable: t("reorder.instructions") } }}>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <Tag className={className} role={role} aria-label={ariaLabel}>
          {items.map((item, index) => (
            <SortableItem key={ids[index]} id={ids[index] as string} name={getName(item, index)} as={itemAs} className={itemClassName} role={itemRole}>
              {(handle) => renderItem(item, index, handle)}
            </SortableItem>
          ))}
          {footer}
        </Tag>
      </SortableContext>
    </DndContext>
  );
}
