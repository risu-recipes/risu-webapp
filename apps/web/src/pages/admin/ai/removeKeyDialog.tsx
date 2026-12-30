import type { AdminAi } from "@risu/shared/ai";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { getAdminAi, removeAdminAi } from "@/api/ai";
import { ConfirmDialog } from "@/components/dialogs/confirmDialog/confirmDialog";
import { refreshAi } from "@/hooks/useAi";
import { useToastAction } from "@/hooks/useToastAction";

interface RemoveKeyDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onRemoved: (settings: AdminAi) => void;
}

export const RemoveKeyDialog: FC<RemoveKeyDialogProps> = ({ isOpen, onClose, onRemoved }) => {
  const { t } = useTranslation("ai");
  const { isPending, run } = useToastAction();
  const remove = async () => {
    const isRemoved = await run(async () => {
      await removeAdminAi();
      refreshAi();
      onRemoved(await getAdminAi());
    }, { success: t("admin.remove.done"), failure: t("admin.remove.failed") });
    if (isRemoved) onClose();
  };
  return (
    <ConfirmDialog isOpen={isOpen} onClose={onClose} title={t("admin.remove.title")} confirmLabel={t("admin.remove.confirm")} onConfirm={remove} isPending={isPending}>
      <p>{t("admin.remove.text")}</p>
    </ConfirmDialog>
  );
};
