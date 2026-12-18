import type { Label, LabelInput } from "@risu/shared/label";
import type { MoveDirection } from "../../../utils/admin/labelOrder";
import { toast } from "@heroui/react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { createLabel, deleteLabel, listLabels, setLabelOrder, updateLabel } from "../../../api/labels";
import { useLive } from "../../../contexts/liveContext";
import { useAsync } from "../../../hooks/useAsync";
import { useToastAction } from "../../../hooks/useToastAction";
import { inOrder, moveId } from "../../../utils/admin/labelOrder";

/** The labels in the admin's order and the admin's changes to them; saving and deleting answer whether it worked */
export function useAdminLabels() {
  const { t } = useTranslation("labels");
  const { labels: version } = useLive();
  // Counting up loads the list again without showing a skeleton in between
  const [reloads, setReloads] = useState(0);
  const { data, error, isLoading, retry } = useAsync(listLabels, version + reloads);
  const { isPending, run } = useToastAction();
  // The order shown right after a move, until the list loaded again
  const [moved, setMoved] = useState<{ base: Label[]; ids: string[] } | null>(null);
  const labels = useMemo(() => (data && moved?.base === data ? inOrder(data, moved.ids) : (data ?? [])), [data, moved]);

  const reload = () => setReloads((count) => count + 1);

  const save = async (label: Label | undefined, values: LabelInput) => {
    const saved = await run(() => (label ? updateLabel(label.id, values) : createLabel(values)), {
      success: label ? t("toast.saved") : t("toast.added"),
      failure: t("toast.saveFailed"),
    });
    if (saved) reload();
    return saved;
  };

  const remove = async (label: Label) => {
    const removed = await run(() => deleteLabel(label.id), { success: t("toast.deleted"), failure: t("toast.deleteFailed") });
    if (removed) reload();
    return removed;
  };

  const move = async (id: string, direction: MoveDirection) => {
    if (!data) return;
    const ids = moveId(labels.map((label) => label.id), id, direction);
    setMoved({ base: data, ids });
    try {
      await setLabelOrder(ids);
    } catch (moveError) {
      console.error(moveError);
      toast.danger(t("toast.orderFailed"));
      setMoved(null);
    }
    reload();
  };

  return { labels, isLoading, error, retry, isPending, save, remove, move };
}
