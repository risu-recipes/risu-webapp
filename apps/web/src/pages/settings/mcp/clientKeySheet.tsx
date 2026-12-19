import type { FC } from "react";
import { defaultAccessDays, defaultAreaAccess } from "@risu/shared/mcpAccess";
import { useTranslation } from "react-i18next";
import { AccessFields } from "../../../components/accessPicker/accessFields";
import { useAccessChoice } from "../../../components/accessPicker/useAccessChoice";
import { jsonConfig } from "../../../utils/integrations/mcpConfig";
import { SecretSheet } from "../secretSheet/secretSheet";
import { Snippet } from "./snippet";
import { useMcpKey } from "./useMcpKey";

interface ClientKeySheetProps {
  url: string;
  onClose: () => void;
}

/** The permission fields of the consent page for a key, then the JSON config holding the key, in the same sheet. */
export const ClientKeySheet: FC<ClientKeySheetProps> = ({ url, onClose }) => {
  const { t } = useTranslation("integrations");
  const { secret, isPending, createKey } = useMcpKey();
  const choice = useAccessChoice({ access: defaultAreaAccess, ends: defaultAccessDays });

  return (
    <SecretSheet
      title={t("mcp.keySheetTitle")}
      revealTitle={t("mcp.keyCreated")}
      submitLabel={t("mcp.keySubmit")}
      warning={t("mcp.keyWarning")}
      isPending={isPending}
      isSubmitDisabled={!choice.isValid}
      reveal={secret && <Snippet label={t("mcp.clients.other")} text={jsonConfig(url, secret)} />}
      onSubmit={() => (choice.isValid ? createKey(choice.scopes, choice.days ?? defaultAccessDays) : undefined)}
      onClose={onClose}
    >
      <AccessFields choice={choice} isDisabled={isPending} />
    </SecretSheet>
  );
};
