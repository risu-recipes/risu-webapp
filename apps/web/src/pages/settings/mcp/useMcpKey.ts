import type { ApiKeyScope } from "@risu/shared/apiKey";
import type { AccessDays } from "@risu/shared/mcpAccess";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { createApiKey } from "../../../api/apiKeys";
import { useToastAction } from "../../../hooks/useToastAction";
import { apiKeyBody, keyDate } from "../../../utils/integrations/apiKeyForm";

/** Makes the key for an MCP client that cannot log in by itself; its secret is kept until dismissed, since it cannot be read again. */
export function useMcpKey() {
  const { t } = useTranslation("integrations");
  const [secret, setSecret] = useState<string | null>(null);
  const { isPending, run } = useToastAction();

  return {
    secret,
    isPending,
    dismiss: () => setSecret(null),
    createKey: async (scopes: ApiKeyScope[], days: AccessDays) => {
      const name = t("mcp.keyName", { date: keyDate() });
      await run(async () => setSecret((await createApiKey(apiKeyBody(name, scopes, days))).secret), { failure: t("apiKeys.createFailed") });
    },
  };
}
