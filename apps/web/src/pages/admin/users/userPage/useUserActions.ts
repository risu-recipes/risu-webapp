import type { AdminUser, ResetLink } from "@risu/shared/admin";
import type { UserRole } from "@risu/shared/user";
import type { BanDuration } from "../../../../utils/admin/banDuration";
import { shownName } from "@risu/shared/user";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { banUser, createResetLink, deleteUser, logOutUserEverywhere, markEmailVerified, setUserRole, turnOffUserTwoFactor, unbanUser } from "../../../../api/admin";
import { useToastAction } from "../../../../hooks/useToastAction";
import { banExpiresAt } from "../../../../utils/admin/banDuration";

/**
 * What an admin can do to one user. Each action tells its outcome in a toast and resolves with whether it worked;
 * `onChanged` runs after one that succeeded (the user loads again), `onDeleted` after the user is gone.
 */
export function useUserActions(user: AdminUser, { onChanged, onDeleted }: { onChanged: () => void; onDeleted: () => void }) {
  const { t } = useTranslation("admin");
  const { isPending, run } = useToastAction();
  const [resetLink, setResetLink] = useState<ResetLink | null>(null);
  const name = shownName(user);
  const failure = t("userPage.actionFailed");

  const change = async (action: () => Promise<unknown>, success?: string): Promise<boolean> => {
    const isDone = await run(action, { success, failure });
    if (isDone) onChanged();
    return isDone;
  };

  return {
    isPending,
    resetLink,
    changeRole: (role: UserRole) => change(() => setUserRole(user.id, role), t("userPage.roleChanged")),
    ban: (duration: BanDuration, reason: string) =>
      change(() => banUser(user.id, { reason: reason.trim() || undefined, expiresAt: banExpiresAt(duration) }), t("userPage.suspended", { name })),
    unban: () => change(() => unbanUser(user.id), t("userPage.unbanned")),
    markEmailVerified: () => change(() => markEmailVerified(user.id), t("userPage.emailMarkedVerified")),
    turnOffTwoFactor: () => change(() => turnOffUserTwoFactor(user.id), t("userPage.twoFactorTurnedOff")),
    logOutEverywhere: () => change(() => logOutUserEverywhere(user.id), t("userPage.loggedOutEverywhere", { name })),
    makeResetLink: async () => {
      let link: ResetLink | null = null;
      await run(async () => {
        link = await createResetLink(user.id);
      }, { failure });
      if (link) setResetLink(link);
    },
    remove: async () => {
      const isDeleted = await run(() => deleteUser(user.id), { success: t("userPage.deleted"), failure });
      if (isDeleted) onDeleted();
      return isDeleted;
    },
  };
}
