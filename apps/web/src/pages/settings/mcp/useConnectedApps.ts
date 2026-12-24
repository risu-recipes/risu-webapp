import type { ConnectedApp, GrantUpdate } from "@risu/shared/mcpAccess";
import { useTranslation } from "react-i18next";
import { disconnectApp, listConnectedApps, updateConnectedApp } from "@/api/oauth";
import { useAsync } from "@/hooks/useAsync";
import { useToastAction } from "@/hooks/useToastAction";

/** The AIs connected over OAuth: the list, changing what one may do, disconnecting one. */
export function useConnectedApps() {
  const { t } = useTranslation("integrations");
  const { isPending, run } = useToastAction();
  const { data, error, retry, reload } = useAsync<ConnectedApp[]>(listConnectedApps);

  return {
    apps: data,
    error,
    retry,
    isPending,
    /** Resolves with whether it was saved, which closes the sheet */
    update: async (id: string, input: GrantUpdate): Promise<boolean> => {
      const done = await run(() => updateConnectedApp(id, input), { success: t("mcp.saved"), failure: t("mcp.saveFailed") });
      if (done) reload();
      return done;
    },
    disconnect: async (id: string): Promise<boolean> => {
      const done = await run(() => disconnectApp(id), { success: t("mcp.disconnected"), failure: t("mcp.disconnectFailed") });
      if (done) reload();
      return done;
    },
  };
}
