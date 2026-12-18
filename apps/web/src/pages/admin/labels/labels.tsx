import type { Label } from "@risu/shared/label";
import type { FC } from "react";
import { Skeleton } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { DeleteDialog } from "../../../components/deleteDialog/deleteDialog";
import { ErrorState } from "../../../components/errorState/errorState";
import { SubPage } from "../../../components/subPage/subPage";
import { LabelList } from "./labelList";
import { LabelSheet } from "./labelSheet/labelSheet";
import { useAdminLabels } from "./useAdminLabels";

/** `/admin/labels`: create, edit, reorder and delete the labels recipes can be marked with. */
export const AdminLabels: FC = () => {
  const { t } = useTranslation("labels");
  const { labels, isLoading, error, retry, isPending, save, remove, move } = useAdminLabels();
  /** The label in the sheet; `null` for a new one */
  const [editing, setEditing] = useState<Label | null | undefined>();
  // Kept after closing, so the dialog keeps its text while it animates out
  const [deleting, setDeleting] = useState<Label | undefined>();
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  if (error) return <ErrorState onRetry={retry} />;

  return (
    <SubPage title={t("title")} backTo="/admin">
      {isLoading ? (
        <Skeleton className="h-60 w-full rounded-card" />
      ) : (
        <LabelList labels={labels} onSelect={setEditing} onMove={(label, direction) => void move(label.id, direction)} onNew={() => setEditing(null)} />
      )}
      <p className="hint px-1">{t("hint")}</p>

      {editing !== undefined && (
        <LabelSheet
          key={editing?.id ?? "new"}
          label={editing ?? undefined}
          isPending={isPending}
          onSave={(values) => save(editing ?? undefined, values)}
          onClose={() => setEditing(undefined)}
          onDelete={(label) => {
            setEditing(undefined);
            setDeleting(label);
            setIsDeleteOpen(true);
          }}
        />
      )}
      <DeleteDialog
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        onDelete={async () => void (deleting && (await remove(deleting)))}
        title={t("deleteDialog.title", { text: deleting?.text ?? "" })}
        description={t("deleteDialog.description")}
      />
    </SubPage>
  );
};
