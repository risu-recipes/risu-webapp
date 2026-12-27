import { useState } from "react";

export function useEditAndDelete<Item>() {
  /** The item in the sheet; `null` for a new one */
  const [editing, setEditing] = useState<Item | null | undefined>();
  // Kept after closing so text survives the exit animation
  const [deleting, setDeleting] = useState<Item | undefined>();
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  return {
    editing,
    deleting,
    isDeleteOpen,
    edit: (item: Item) => setEditing(item),
    startNew: () => setEditing(null),
    closeSheet: () => setEditing(undefined),
    askDelete: (item: Item) => {
      setEditing(undefined);
      setDeleting(item);
      setIsDeleteOpen(true);
    },
    closeDelete: () => setIsDeleteOpen(false),
  };
}
