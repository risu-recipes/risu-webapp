import type { CreatedHouseholdInvite, HouseholdInvite } from "@risu/shared/household";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { createInvite, listInvites, revokeInvite } from "../../../api/household";
import { useAsync } from "../../../hooks/useAsync";
import { useToastAction } from "../../../hooks/useToastAction";
import { householdErrorMessage } from "../../../utils/household/householdErrorMessage";
import { isRateLimited, retryWhen } from "../../../utils/retryWait/retryWait";

/** The open invites of the household, the one just created (its link is shown once), and revoking. */
export function useHouseholdInvites(isOpen: boolean) {
  const { t } = useTranslation("household");
  const [version, setVersion] = useState(0);
  const [created, setCreated] = useState<CreatedHouseholdInvite | null>(null);
  // Only creating an invite is limited (per household and day, and by-username checks per minute)
  const { isPending, run } = useToastAction((error, fallback) =>
    isRateLimited(error) ? t("invite.rateLimited", { when: retryWhen(error) }) : householdErrorMessage(error, fallback));
  // Nothing to load while the sheet is closed
  const load = useCallback(() => (isOpen ? listInvites() : Promise.resolve<HouseholdInvite[]>([])), [isOpen]);
  const { data, error, retry } = useAsync(load, version);
  const reload = () => setVersion((count) => count + 1);

  return {
    invites: isOpen ? data : undefined,
    error: isOpen ? error : undefined,
    retry,
    isPending,
    created,
    clearCreated: () => setCreated(null),
    /** Without a target: a link anyone can use once. The person invited by username is notified in the app, so their link is not shown */
    create: async (target: { email?: string; username?: string } = {}): Promise<boolean> => {
      const done = await run(async () => {
        const invite = await createInvite(target);
        if (!target.username) setCreated(invite);
      }, { success: target.username ? t("invite.sent") : t("invite.created"), failure: t("invite.createFailed") });
      if (done) reload();
      return done;
    },
    revoke: async (id: string) => {
      if (await run(() => revokeInvite(id), { success: t("invite.revoked"), failure: t("invite.revokeFailed") })) reload();
    },
  };
}
