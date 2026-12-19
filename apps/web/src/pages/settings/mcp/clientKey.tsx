import type { FC } from "react";
import { Button } from "@heroui/react";
import { defaultAccessDays, defaultAreaAccess } from "@risu/shared/mcpAccess";
import { KeyRound } from "lucide-react";
import { useTranslation } from "react-i18next";
import { AccessFields } from "../../../components/accessPicker/accessFields";
import { useAccessChoice } from "../../../components/accessPicker/useAccessChoice";
import { jsonConfig, KEY_PLACEHOLDER } from "../../../utils/integrations/mcpConfig";
import { CreatedSecret } from "../apiKeys/createdSecret";
import { Snippet } from "./snippet";
import { useMcpKey } from "./useMcpKey";

interface ClientKeyProps {
  url: string;
}

/** For MCP clients that cannot log in by themselves: a key with the same permission fields as the consent page. */
export const ClientKey: FC<ClientKeyProps> = ({ url }) => {
  const { t } = useTranslation("integrations");
  const { secret, isPending, createKey, dismiss } = useMcpKey();
  const choice = useAccessChoice({ access: defaultAreaAccess, ends: defaultAccessDays });

  return (
    <div className="flex flex-col gap-3">
      {secret ? (
        <CreatedSecret
          title={t("mcp.keyCreated")}
          warning={t("mcp.keyWarning")}
          secret={secret}
          messages={{ copy: t("copy"), copied: t("copied"), copyFailed: t("copyFailed"), close: t("close") }}
          onDismiss={dismiss}
        />
      ) : (
        <>
          <AccessFields choice={choice} isDisabled={isPending} />
          <Button variant="secondary" fullWidth isPending={isPending} isDisabled={!choice.isValid} onPress={() => void createKey(choice.scopes, choice.days ?? defaultAccessDays)}>
            <KeyRound />
            {t("mcp.createKey")}
          </Button>
        </>
      )}
      <Snippet label={t("mcp.clients.other")} text={jsonConfig(url, secret ?? KEY_PLACEHOLDER)} />
    </div>
  );
};
