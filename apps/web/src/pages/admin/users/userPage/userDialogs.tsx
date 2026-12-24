import type { AdminUser } from "@risu/shared/admin";
import type { FC } from "react";
import type { useUserActions } from "./useUserActions";
import { shownName } from "@risu/shared/user";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "@/components/dialogs/confirmDialog/confirmDialog";
import { DeleteDialog } from "@/components/dialogs/deleteDialog/deleteDialog";
import { SuspendSheet } from "./suspendSheet";

/** What asks before it happens */
export type Confirming = "verifyEmail" | "logOut" | "twoFactor" | "suspend" | "delete";

interface UserDialogsProps {
  user: AdminUser;
  /** The one that is open */
  confirming: Confirming | null;
  onClose: () => void;
  actions: ReturnType<typeof useUserActions>;
}

/** What opens over the page of a user: the confirmations and the suspend sheet. */
export const UserDialogs: FC<UserDialogsProps> = ({ user, confirming, onClose, actions }) => {
  const { t } = useTranslation("admin");
  const { isPending } = actions;
  const name = shownName(user);

  /** Runs the confirmed action and closes its dialog. */
  const confirm = async (action: () => Promise<unknown>) => {
    await action();
    onClose();
  };

  return (
    <>
      <ConfirmDialog
        isOpen={confirming === "verifyEmail"}
        onClose={onClose}
        status="accent"
        title={t("userPage.emailConfirmTitle")}
        confirmLabel={t("userPage.markEmailVerified")}
        isPending={isPending}
        onConfirm={() => confirm(actions.markEmailVerified)}
      >
        <p>{t("userPage.emailUnverified")}</p>
      </ConfirmDialog>

      <ConfirmDialog
        isOpen={confirming === "logOut"}
        onClose={onClose}
        title={t("userPage.logOutConfirmTitle", { name })}
        confirmLabel={t("userPage.logOutEverywhere")}
        isPending={isPending}
        onConfirm={() => confirm(actions.logOutEverywhere)}
      >
        <p>{t("userPage.logOutEverywhereText", { name })}</p>
      </ConfirmDialog>

      <ConfirmDialog
        isOpen={confirming === "twoFactor"}
        onClose={onClose}
        title={t("userPage.twoFactorConfirmTitle", { name })}
        confirmLabel={t("userPage.twoFactorTurnOff")}
        isPending={isPending}
        onConfirm={() => confirm(actions.turnOffTwoFactor)}
      >
        <p>{t("userPage.twoFactorConfirmText", { name })}</p>
      </ConfirmDialog>

      <SuspendSheet name={name} isAdmin={user.role === "admin"} isOpen={confirming === "suspend"} onOpenChange={(isOpen) => !isOpen && onClose()} isPending={isPending} onSuspend={actions.ban} />

      <DeleteDialog
        isOpen={confirming === "delete"}
        onClose={onClose}
        onDelete={async () => {
          await actions.remove();
        }}
        typedName={user.email}
        title={t("userPage.deleteConfirm", { name })}
        description={t("userPage.deleteText", { name })}
      />
    </>
  );
};
