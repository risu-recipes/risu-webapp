import type { AdminCategory, CategoryInput } from "@risu/shared/category";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { createCategory, deleteCategory, listAdminCategories, updateCategory } from "@/api/categories";
import { useLive } from "@/contexts/liveContext";
import { refreshCategories } from "@/hooks/useCategories";
import { useAdminResource } from "../editable/useAdminResource";
import { sortCategories } from "./utils/categoryList";

/** Changes answer whether they worked */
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
