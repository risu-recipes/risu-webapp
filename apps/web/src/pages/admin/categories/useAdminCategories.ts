import type { AdminCategory, CategoryInput } from "@risu/shared/category";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { createCategory, deleteCategory, listAdminCategories, updateCategory } from "../../../api/categories";
import { useLive } from "../../../contexts/liveContext";
import { refreshCategories } from "../../../hooks/useCategories";
import { sortCategories } from "../../../utils/admin/categoryList";
import { useAdminResource } from "../editable/useAdminResource";

/** The categories with their recipe counts, by name, and the admin's changes to them; each change answers whether it worked */
export function useAdminCategories() {
  const { t } = useTranslation("categories");
  const { categories: version } = useLive();
  const { data, ...rest } = useAdminResource<AdminCategory, CategoryInput>({
    load: listAdminCategories,
    liveVersion: version,
    create: createCategory,
    update: updateCategory,
    remove: deleteCategory,
    toasts: { added: t("toast.added"), saved: t("toast.saved"), saveFailed: t("toast.saveFailed"), deleted: t("toast.deleted"), deleteFailed: t("toast.deleteFailed") },
    onChanged: refreshCategories,
  });
  const categories = useMemo(() => sortCategories(data ?? []), [data]);
  return { categories, ...rest };
}
