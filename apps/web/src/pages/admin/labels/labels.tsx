import type { Label } from "@risu/shared/label";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { DeleteDialog } from "../../../components/deleteDialog/deleteDialog";
import { ErrorState } from "../../../components/errorState/errorState";
import { EditListLoading } from "../../../components/loading/editListLoading";
import { SubPage } from "../../../components/subPage/subPage";
import { useEditAndDelete } from "../editable/useEditAndDelete";
import { LabelList } from "./labelList";
import { LabelSheet } from "./labelSheet/labelSheet";
import { useAdminLabels } from "./useAdminLabels";

/** `/admin/labels`: create, edit and delete the labels recipes can be marked with; they are listed alphabetically. */
export const AdminLabels: FC = () => {
  const { t } = useTranslation("labels");
  const { labels, isLoading, error, retry, isPending, save, remove } = useAdminLabels();
  const { editing, deleting, isDeleteOpen, edit, startNew, closeSheet, askDelete, closeDelete } = useEditAndDelete<Label>();

  if (error) return <ErrorState onRetry={retry} />;

  return (
    <SubPage title={t("title")} backTo="/admin">
      {isLoading ? (
        <EditListLoading />
      ) : (
        <LabelList labels={labels} onSelect={edit} onNew={startNew} />
      )}
      <p className="hint px-1">{t("hint")}</p>

      {editing !== undefined && (
        <LabelSheet
          key={editing?.id ?? "new"}
          label={editing ?? undefined}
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
        title={t("deleteDialog.title", { text: deleting?.text ?? "" })}
        description={t("deleteDialog.description")}
      />
    </SubPage>
  );
};
