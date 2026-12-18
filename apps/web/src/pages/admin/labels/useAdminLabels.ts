import type { Label, LabelInput } from "@risu/shared/label";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { createLabel, deleteLabel, listLabels, updateLabel } from "../../../api/labels";
import { useLive } from "../../../contexts/liveContext";
import { useAsync } from "../../../hooks/useAsync";
import { useToastAction } from "../../../hooks/useToastAction";
import { sortLabels } from "../../../utils/recipeUtils/sortLabels";

/** The labels, alphabetically, and the admin's changes to them; saving and deleting answer whether it worked */
export function useAdminLabels() {
  const { t, i18n } = useTranslation("labels");
  const { labels: version } = useLive();
  // Counting up loads the list again without showing a skeleton in between
  const [reloads, setReloads] = useState(0);
  const { data, error, isLoading, retry } = useAsync(listLabels, version + reloads);
  const { isPending, run } = useToastAction();
  const labels = useMemo(() => sortLabels(data ?? [], i18n.language), [data, i18n.language]);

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

  return { labels, isLoading, error, retry, isPending, save, remove };
}
