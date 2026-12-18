import type { AdminCategory, CategoryInput } from "@risu/shared/category";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { createCategory, deleteCategory, listAdminCategories, updateCategory } from "../../../api/categories";
import { useLive } from "../../../contexts/liveContext";
import { useAsync } from "../../../hooks/useAsync";
import { refreshCategories } from "../../../hooks/useCategories";
import { useToastAction } from "../../../hooks/useToastAction";
import { sortCategories } from "../../../utils/admin/categoryList";

/** The categories with their recipe counts, by name, and the admin's changes to them; each change answers whether it worked */
export function useAdminCategories() {
  const { t } = useTranslation("categories");
  const { categories: version } = useLive();
  // Counting up loads the list again without showing a skeleton in between
  const [reloads, setReloads] = useState(0);
  const { data, error, isLoading, retry } = useAsync(listAdminCategories, version + reloads);
  const { isPending, run } = useToastAction();
  const categories = useMemo(() => sortCategories(data ?? []), [data]);

  const changed = () => {
    refreshCategories();
    setReloads((count) => count + 1);
  };

  const save = async (category: AdminCategory | undefined, values: CategoryInput) => {
    const saved = await run(() => (category ? updateCategory(category.id, values) : createCategory(values)), {
      success: category ? t("toast.saved") : t("toast.added"),
      failure: t("toast.saveFailed"),
    });
    if (saved) changed();
    return saved;
  };

  const remove = async (category: AdminCategory) => {
    const removed = await run(() => deleteCategory(category.id), { success: t("toast.deleted"), failure: t("toast.deleteFailed") });
    if (removed) changed();
    return removed;
  };

  return { categories, isLoading, error, retry, isPending, save, remove };
}
