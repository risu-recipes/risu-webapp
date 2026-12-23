import type { AdminCategory } from "@risu/shared/category";
import type { FC } from "react";
import { mainMealShare } from "@risu/shared/nutrition/meals";
import { useTranslation } from "react-i18next";
import { DeleteDialog } from "../../../components/deleteDialog/deleteDialog";
import { ErrorState } from "../../../components/errorState/errorState";
import { EditListLoading } from "../../../components/loading/editListLoading";
import { SubPage } from "../../../components/subPage/subPage";
import { formatPercent } from "../../../utils/numberUtils";
import { useEditAndDelete } from "../editable/useEditAndDelete";
import { CategoryList } from "./categoryList";
import { CategorySheet } from "./categorySheet/categorySheet";
import { useAdminCategories } from "./useAdminCategories";

/** `/admin/categories`: add, edit and delete the recipe categories. */
export const AdminCategories: FC = () => {
  const { t } = useTranslation("categories");
  const { categories, isLoading, error, retry, isPending, save, remove } = useAdminCategories();
  const { editing, deleting, isDeleteOpen, edit, startNew, closeSheet, askDelete, closeDelete } = useEditAndDelete<AdminCategory>();

  if (error) return <ErrorState onRetry={retry} />;

  return (
    <SubPage title={t("title")} backTo="/admin" intro={t("intro")}>
      {isLoading ? (
        <EditListLoading />
      ) : (
        <CategoryList categories={categories} onSelect={edit} onNew={startNew} />
      )}
      <p className="hint px-1">{t("sharesHint", { share: formatPercent(mainMealShare) })}</p>

      {editing !== undefined && (
        <CategorySheet
          key={editing?.id ?? "new"}
          category={editing ?? undefined}
          isPending={isPending}
          onSave={(values) => save(editing ?? undefined, values)}
          onClose={closeSheet}
          onDelete={askDelete}
        />
      )}
      <DeleteDialog
        isOpen={isDeleteOpen}
        onClose={closeDelete}
        onDelete={async () => void (deleting && (await remove(deleting)))}
        title={t("deleteDialog.title", { name: deleting?.name ?? "" })}
        description={deleting ? (deleting.recipeCount > 0 ? t("deleteDialog.description", { count: deleting.recipeCount }) : t("deleteDialog.unused")) : undefined}
      />
    </SubPage>
  );
};
