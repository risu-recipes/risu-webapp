import { useState } from "react";

/** Which item the edit sheet shows (a new one, or an existing one) and which one the delete dialog asks about */
export function useEditAndDelete<Item>() {
  /** The item in the sheet; `null` for a new one */
  const [editing, setEditing] = useState<Item | null | undefined>();
  // Kept after closing, so the dialog keeps its text while it animates out
  const [deleting, setDeleting] = useState<Item | undefined>();
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  return {
    editing,
    deleting,
    isDeleteOpen,
    edit: (item: Item) => setEditing(item),
    startNew: () => setEditing(null),
    closeSheet: () => setEditing(undefined),
    /** Closes the sheet and asks whether to delete */
    askDelete: (item: Item) => {
      setEditing(undefined);
      setDeleting(item);
      setIsDeleteOpen(true);
    },
    closeDelete: () => setIsDeleteOpen(false),
  };
}
