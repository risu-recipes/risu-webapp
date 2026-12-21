import type { AdminInvite, CreatedInvite, InviteStatus } from "@risu/shared/admin";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { createInvite, listInvites, revokeInvite } from "../../../api/admin";
import { useAsync } from "../../../hooks/useAsync";
import { useToastAction } from "../../../hooks/useToastAction";
import { inviteBody } from "../../../utils/admin/inviteForm";

export type InviteFilter = InviteStatus | "all";

/** The invites of the admin page: the list by status, the one just created (its link is shown once), revoking. */
export function useInvites() {
  const { t } = useTranslation("admin");
  const [filter, setFilter] = useState<InviteFilter>("open");
  const [version, setVersion] = useState(0);
  const [created, setCreated] = useState<CreatedInvite | null>(null);
  const { isPending, run } = useToastAction();
  const load = useCallback(() => listInvites(filter === "all" ? undefined : filter), [filter]);
  const { data, error, retry } = useAsync<AdminInvite[]>(load, version);
  const reload = () => setVersion((count) => count + 1);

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
      let invite: CreatedInvite | null = null;
      const done = await run(async () => {
        invite = await createInvite(inviteBody(email, expiresInDays));
      }, { success: t("invites.created"), failure: t("invites.createFailed") });
      if (invite) setCreated(invite);
      if (done) reload();
      return done;
    },
    revoke: async (id: string) => {
      if (await run(() => revokeInvite(id), { success: t("invites.revoked"), failure: t("userPage.actionFailed") })) reload();
    },
  };
}
