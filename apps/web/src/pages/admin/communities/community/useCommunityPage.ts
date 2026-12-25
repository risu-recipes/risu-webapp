import type { AdminCommunity } from "@risu/shared/community";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { isApiRequestError } from "@/api/client";
import * as api from "@/api/communities";
import { useAsync } from "@/hooks/useAsync";
import { useToastAction } from "@/hooks/useToastAction";
import { apiErrorMessage } from "@/utils/apiErrorMessage";

/** One community with everything its admin can do; each change tells its outcome in a toast and answers whether it worked. */
export function useCommunityPage(id: string) {
  const { t } = useTranslation("communities");
  const navigate = useNavigate();
  const load = useCallback(() => api.getAdminCommunity(id), [id]);
  const { data, error, retry, reload } = useAsync(load);
  const { isPending, run } = useToastAction();

  const change = async (action: () => Promise<unknown>, success: string): Promise<boolean> => {
    const isDone = await run(action, { success, failure: t("page.actionFailed") });
    if (isDone) reload();
    return isDone;
  };

  /** `nextAdmin` is who takes over when this is the admin server: without its answer nobody can leave */
  const leave = (community: AdminCommunity, nextAdmin: string | undefined) =>
    run(
      async () => {
        await api.leaveCommunity(id);
        navigate("/admin/communities", { replace: true });
      },
      {
        success: t("leave.left", { name: community.name }),
        failure: t("page.actionFailed"),
        errorMessage: (failure, fallback) =>
          nextAdmin && isApiRequestError(failure) && failure.code === "server_unreachable" ? t("leave.failedNextAdmin", { name: nextAdmin }) : apiErrorMessage(failure, fallback),
      }
    );

  return {
    community: data,
    error,
    retry,
    reload,
    isPending,
    makeAdmin: (key: string, name: string) => change(() => api.makeServerAdmin(id, key), t("server.isAdminNow", { name })),
    remove: (key: string, name: string) => change(() => api.removeServer(id, key), t("server.removed", { name })),
    revokeInvite: (inviteId: string) => change(() => api.revokeServerInvite(id, inviteId), t("invite.revoked")),
    leave,
  };
}
