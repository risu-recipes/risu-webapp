import { useAsync } from "@/hooks/useAsync";
import { useToastAction } from "@/hooks/useToastAction";

interface AdminResourceOptions<Item extends { id: string }, Input> {
  /** Keep its identity stable */
  load: () => Promise<Item[]>;
  /** A change reloads the list */
  liveVersion: number;
  create: (input: Input) => Promise<unknown>;
  update: (id: string, input: Input) => Promise<unknown>;
  remove: (id: string) => Promise<unknown>;
  toasts: { added: string; saved: string; saveFailed: string; deleted: string; deleteFailed: string };
  onChanged?: () => void;
}

/** Saving and deleting answer whether they worked */
export function useAdminResource<Item extends { id: string }, Input>({ load, liveVersion, create, update, remove, toasts, onChanged }: AdminResourceOptions<Item, Input>) {
  const { data, error, isLoading, retry, reload } = useAsync(load, liveVersion);
  const { isPending, run } = useToastAction();

  const changed = () => {
    onChanged?.();
    reload();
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
