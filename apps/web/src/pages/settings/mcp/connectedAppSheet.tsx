import type { ConnectedApp, GrantUpdate } from "@risu/shared/mcpAccess";
import type { FC } from "react";
import { Button } from "@heroui/react";
import { accessOfScopes } from "@risu/shared/mcpAccess";
import { useTranslation } from "react-i18next";
import { AccessFields } from "../../../components/accessPicker/accessFields";
import { useAccessChoice } from "../../../components/accessPicker/useAccessChoice";
import { ResponsiveDialog } from "../../../components/responsiveDialog/responsiveDialog";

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
    <ResponsiveDialog isOpen onOpenChange={(isOpen) => !isOpen && onClose()} title={app.clientName}>
      <ResponsiveDialog.Body className="flex flex-col gap-5">
        <p className="hint">{t("mcp.connectedVia", { host: app.redirectHost })}</p>
        <AccessFields choice={choice} isDisabled={isPending} />
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer>
        <Button variant="danger-soft" className="me-auto" onPress={onDisconnect}>
          {t("mcp.disconnect")}
        </Button>
        <Button variant="ghost" onPress={onClose}>
          {t("common:actions.cancel")}
        </Button>
        <Button variant="primary" isPending={isPending} isDisabled={!choice.isValid} onPress={() => void save()}>
          {t("mcp.save")}
        </Button>
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
