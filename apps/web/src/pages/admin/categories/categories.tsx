import type { AdminCategory } from "@risu/shared/category";
import type { FC } from "react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { DeleteDialog } from "../../../components/deleteDialog/deleteDialog";
import { ErrorState } from "../../../components/errorState/errorState";
import { EditListLoading } from "../../../components/loading/editListLoading";
import { SubPage } from "../../../components/subPage/subPage";
import { CategoryList } from "./categoryList";
import { CategorySheet } from "./categorySheet/categorySheet";
import { useAdminCategories } from "./useAdminCategories";

/** `/admin/categories`: add, edit and delete the recipe categories. */
export const AdminCategories: FC = () => {
  const { t } = useTranslation("categories");
  const { categories, isLoading, error, retry, isPending, save, remove } = useAdminCategories();
  /** The category in the sheet; `null` for a new one */
  const [editing, setEditing] = useState<AdminCategory | null | undefined>();
  // Kept after closing, so the dialog keeps its text while it animates out
  const [deleting, setDeleting] = useState<AdminCategory | undefined>();
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  if (error) return <ErrorState onRetry={retry} />;

  return (
    <SubPage title={t("title")} backTo="/admin">
      {isLoading ? (
        <EditListLoading />
      ) : (
        <CategoryList categories={categories} onSelect={setEditing} onNew={() => setEditing(null)} />
      )}
      <p className="hint px-1">{t("intro")}</p>

      {editing !== undefined && (
        <CategorySheet
          key={editing?.id ?? "new"}
          category={editing ?? undefined}
          isPending={isPending}
          onSave={(values) => save(editing ?? undefined, values)}
          onClose={() => setEditing(undefined)}
          onDelete={(category) => {
            setEditing(undefined);
            setDeleting(category);
            setIsDeleteOpen(true);
          }}
        />
      )}
      <DeleteDialog
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        onDelete={async () => void (deleting && (await remove(deleting)))}
        title={t("deleteDialog.title", { name: deleting?.name ?? "" })}
        description={deleting ? (deleting.recipeCount > 0 ? t("deleteDialog.description", { count: deleting.recipeCount }) : t("deleteDialog.unused")) : undefined}
      />
    </SubPage>
  );
};
