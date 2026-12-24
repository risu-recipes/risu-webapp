import type { ConnectedApp, GrantUpdate } from "@risu/shared/mcpAccess";
import type { FC } from "react";
import { Button } from "@heroui/react";
import { accessOfScopes } from "@risu/shared/mcpAccess";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "@/components/dialogs/responsiveDialog/responsiveDialog";
import { AccessFields } from "@/components/fields/accessPicker/accessFields";
import { useAccessChoice } from "@/components/fields/accessPicker/useAccessChoice";
import { formatDate } from "@/utils/dates/formatDate";

interface ConnectedAppSheetProps {
  app: ConnectedApp;
  isPending: boolean;
  /** Answers whether it was saved; the sheet closes then */
  onSave: (input: GrantUpdate) => Promise<boolean>;
  onDisconnect: () => void;
  onClose: () => void;
}

/** Sheet to change what a connected AI may do and until when, without connecting it again, or to disconnect it. */
export const ConnectedAppSheet: FC<ConnectedAppSheetProps> = ({ app, isPending, onSave, onDisconnect, onClose }) => {
  const { t } = useTranslation(["integrations", "common"]);
  const choice = useAccessChoice({ access: accessOfScopes(app.scopes), ends: "unchanged", currentEnd: app.expiresAt });

  const save = async () => {
    if (await onSave({ scopes: choice.scopes, ...(choice.days === undefined ? {} : { days: choice.days }) })) onClose();
  };

  return (
    <ResponsiveDialog isOpen onOpenChange={(isOpen) => !isOpen && onClose()} title={<bdi>{app.clientName}</bdi>}>
      <ResponsiveDialog.Body className="flex flex-col gap-5">
        <p className="hint">{t("mcp.connectedVia", { date: formatDate(app.createdAt), host: app.redirectHost })}</p>
        <AccessFields choice={choice} isDisabled={isPending} />
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer>
        <Button variant="danger-soft" className="me-auto" onPress={onDisconnect}>
          {t("mcp.disconnect")}
        </Button>
        <ResponsiveDialog.Cancel onPress={onClose} />
        <Button variant="primary" isPending={isPending} isDisabled={!choice.isValid} onPress={() => void save()}>
          {t("mcp.save")}
        </Button>
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
