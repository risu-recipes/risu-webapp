import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "@/components/dialogs/confirmDialog/confirmDialog";

export type WebhookAction = "delete" | "regenerate";

interface WebhookConfirmProps {
  action: WebhookAction | null;
  url: string;
  isPending: boolean;
  onClose: () => void;
  onConfirm: (action: WebhookAction) => Promise<unknown>;
}

/** Asks before deleting a webhook or replacing its secret, which both break the receiver. */
export const WebhookConfirm: FC<WebhookConfirmProps> = ({ action, url, isPending, onClose, onConfirm }) => {
  const { t } = useTranslation("integrations");
  const isDelete = action === "delete";
  return (
    <ConfirmDialog
      isOpen={action !== null}
      onClose={onClose}
      title={isDelete ? t("webhooks.deleteTitle") : t("webhooks.regenerateTitle")}
      confirmLabel={isDelete ? t("webhooks.delete") : t("webhooks.regenerate")}
      isPending={isPending}
      onConfirm={async () => {
        if (action) await onConfirm(action);
        onClose();
      }}
    >
      <p>{isDelete ? t("webhooks.deleteText", { url }) : t("webhooks.regenerateText")}</p>
    </ConfirmDialog>
  );
};
