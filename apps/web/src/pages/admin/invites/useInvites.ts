import type { AdminInvite, CreatedInvite, InviteStatus } from "@risu/shared/admin";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { createInvite, listInvites, revokeInvite } from "@/api/admin";
import { useAsync } from "@/hooks/useAsync";
import { useToastAction } from "@/hooks/useToastAction";
import { inviteBody } from "./utils/inviteForm";

export type InviteFilter = InviteStatus | "all";

/** The invites of the admin page: the list by status, the one just created (its link is shown once), revoking. */
export function useInvites() {
  const { t } = useTranslation("admin");
  const [filter, setFilter] = useState<InviteFilter>("open");
  const [created, setCreated] = useState<CreatedInvite | null>(null);
  const { isPending, run } = useToastAction();
  const load = useCallback(() => listInvites(filter === "all" ? undefined : filter), [filter]);
  const { data, error, retry, reload } = useAsync<AdminInvite[]>(load);

  return {
    filter,
    setFilter,
    invites: data,
    error,
    retry,
    isPending,
    created,
    dismissCreated: () => setCreated(null),
    create: async (email: string, expiresInDays: number): Promise<boolean> => {
      const done = await run(async () => setCreated(await createInvite(inviteBody(email, expiresInDays))), { success: t("invites.created"), failure: t("invites.createFailed") });
      if (done) reload();
      return done;
    },
    revoke: async (id: string) => {
      if (await run(() => revokeInvite(id), { success: t("invites.revoked"), failure: t("userPage.actionFailed") })) reload();
    },
  };
}
