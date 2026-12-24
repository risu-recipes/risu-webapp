import type { ApiKey, ApiKeyScope, CreatedApiKey } from "@risu/shared/apiKey";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { createApiKey, listApiKeys, revokeApiKey } from "@/api/apiKeys";
import { useAsync } from "@/hooks/useAsync";
import { useToastAction } from "@/hooks/useToastAction";
import { apiKeyBody } from "../utils/apiKeyForm";

/** The API keys of the user: the list, the key just made (its secret is shown once), revoking. */
export function useApiKeys() {
  const { t } = useTranslation("integrations");
  const [created, setCreated] = useState<CreatedApiKey | null>(null);
  const { isPending, run } = useToastAction();
  const { data, error, retry, reload } = useAsync<ApiKey[]>(listApiKeys);

  return {
    keys: data,
    error,
    retry,
    isPending,
    created,
    dismissCreated: () => setCreated(null),
    /** Resolves with whether the key was made, which clears the form */
    create: async (name: string, scopes: ApiKeyScope[], days: number): Promise<boolean> => {
      const done = await run(async () => setCreated(await createApiKey(apiKeyBody(name, scopes, days))), { failure: t("apiKeys.createFailed") });
      if (done) reload();
      return done;
    },
    revoke: async (id: string) => {
      if (await run(() => revokeApiKey(id), { success: t("apiKeys.revoked"), failure: t("apiKeys.revokeFailed") })) reload();
    },
  };
}
