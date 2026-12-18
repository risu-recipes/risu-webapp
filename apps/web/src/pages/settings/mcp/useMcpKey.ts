import { useState } from "react";
import { useTranslation } from "react-i18next";
import { createApiKey } from "../../../api/apiKeys";
import { useToastAction } from "../../../hooks/useToastAction";
import { apiKeyBody, keyDate, MCP_KEY_DAYS, mcpKeyScopes } from "../../../utils/integrations/apiKeyForm";

/** Makes the key for an AI client (no admin scopes, a year long); its secret is kept until dismissed, since it cannot be read again. */
export function useMcpKey() {
  const { t } = useTranslation("integrations");
  const [secret, setSecret] = useState<string | null>(null);
  const { isPending, run } = useToastAction();

  return {
    secret,
    isPending,
    dismiss: () => setSecret(null),
    createKey: async () => {
      const name = t("mcp.keyName", { date: keyDate() });
      await run(async () => setSecret((await createApiKey(apiKeyBody(name, mcpKeyScopes, MCP_KEY_DAYS))).secret), { failure: t("apiKeys.createFailed") });
    },
  };
}
