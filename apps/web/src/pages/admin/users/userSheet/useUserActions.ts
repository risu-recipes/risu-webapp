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
 * What an admin can do to one user. Each action tells its outcome in a toast; `onChanged` runs after one that
 * changed the user (the list loads again), `onDeleted` after the user is gone.
 */
export function useUserActions(user: AdminUser, { onChanged, onDeleted }: { onChanged: () => void; onDeleted: () => void }) {
  const { t } = useTranslation("admin");
  const { isPending, run } = useToastAction();
  const [resetLink, setResetLink] = useState<ResetLink | null>(null);
  const name = shownName(user);
  const failure = t("sheet.actionFailed");

  const change = async (action: () => Promise<unknown>, success?: string) => {
    if (await run(action, { success, failure })) onChanged();
  };

  return {
    isPending,
    resetLink,
    changeRole: (role: UserRole) => change(() => setUserRole(user.id, role), t("sheet.roleChanged")),
    ban: (duration: BanDuration, reason: string) =>
      change(() => banUser(user.id, { reason: reason.trim() || undefined, expiresAt: banExpiresAt(duration) }), t("sheet.suspended", { name })),
    unban: () => change(() => unbanUser(user.id), t("sheet.unbanned")),
    markEmailVerified: () => change(() => markEmailVerified(user.id), t("sheet.emailMarkedVerified")),
    turnOffTwoFactor: () => change(() => turnOffUserTwoFactor(user.id), t("sheet.twoFactorTurnedOff")),
    logOutEverywhere: () => run(() => logOutUserEverywhere(user.id), { success: t("sheet.loggedOutEverywhere", { name }), failure }),
    makeResetLink: async () => {
      let link: ResetLink | null = null;
      await run(async () => {
        link = await createResetLink(user.id);
      }, { failure });
      if (link) setResetLink(link);
    },
    remove: async () => {
      const isDeleted = await run(() => deleteUser(user.id), { success: t("sheet.deleted"), failure });
      if (isDeleted) onDeleted();
      return isDeleted;
    },
  };
}
