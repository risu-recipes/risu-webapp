import { useState } from "react";
import { useAsync } from "../../../hooks/useAsync";
import { useToastAction } from "../../../hooks/useToastAction";

interface AdminResourceOptions<Item extends { id: string }, Input> {
  /** Loads the list; keep its identity stable (an API function) */
  load: () => Promise<Item[]>;
  /** The live counter of the resource: a change loads the list again */
  liveVersion: number;
  create: (input: Input) => Promise<unknown>;
  update: (id: string, input: Input) => Promise<unknown>;
  remove: (id: string) => Promise<unknown>;
  toasts: { added: string; saved: string; saveFailed: string; deleted: string; deleteFailed: string };
  /** Runs after each change that worked */
  onChanged?: () => void;
}

/** A list the admin edits (categories, labels) and their changes; saving and deleting answer whether it worked */
export function useAdminResource<Item extends { id: string }, Input>({ load, liveVersion, create, update, remove, toasts, onChanged }: AdminResourceOptions<Item, Input>) {
  // Counting up loads the list again without showing a skeleton in between
  const [reloads, setReloads] = useState(0);
  const { data, error, isLoading, retry } = useAsync(load, liveVersion + reloads);
  const { isPending, run } = useToastAction();

  const changed = () => {
    onChanged?.();
    setReloads((count) => count + 1);
  };

  const save = async (item: Item | undefined, values: Input) => {
    const saved = await run(() => (item ? update(item.id, values) : create(values)), { success: item ? toasts.saved : toasts.added, failure: toasts.saveFailed });
    if (saved) changed();
    return saved;
  };

  const removeItem = async (item: Item) => {
    const removed = await run(() => remove(item.id), { success: toasts.deleted, failure: toasts.deleteFailed });
    if (removed) changed();
    return removed;
  };

  return { data, isLoading, error, retry, isPending, save, remove: removeItem };
}
