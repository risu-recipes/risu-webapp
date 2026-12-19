import type { AdminUser } from "@risu/shared/admin";
import type { FC } from "react";
import { Button } from "@heroui/react";
import { LogOut, ShieldCheck, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { DeleteDialog } from "../../../../components/deleteDialog/deleteDialog";
import { ResponsiveDialog } from "../../../../components/responsiveDialog/responsiveDialog";
import { SegmentedControl } from "../../../../components/segmentedControl/segmentedControl";
import { useInstance } from "../../../../hooks/useInstance";
import { formatDate } from "../../../../utils/admin/formatDate";
import { shownName } from "../../../../utils/shownName";
import { BanSection } from "./banSection";
import { ResetLinkSection } from "./resetLinkSection";
import { SheetSection } from "./sheetSection";
import { TwoFactorSection } from "./twoFactorSection";
import { useUserActions } from "./useUserActions";
import { VerifyEmailSection } from "./verifyEmailSection";

interface UserSheetProps {
  user: AdminUser;
  /** The signed-in admin's own account: it cannot be suspended, deleted or logged out everywhere, and keeps its role */
  isSelf: boolean;
  onClose: () => void;
  onChanged: () => void;
}

/** Everything an admin can do to one user, in a sheet over the list. */
export const UserSheet: FC<UserSheetProps> = ({ user, isSelf, onClose, onChanged }) => {
  const { t } = useTranslation(["admin", "common"]);
  const { instance } = useInstance();
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const actions = useUserActions(user, {
    onChanged,
    onDeleted: () => {
      onChanged();
      onClose();
    },
  });
  const name = shownName(user);

  return (
    <>
      <ResponsiveDialog isOpen onOpenChange={(open) => !open && onClose()} title={name}>
        <ResponsiveDialog.Body className="flex flex-col gap-5">
          <p className="hint">
            {t("common:handle", { username: user.username })} · {user.email} · {t("sheet.joined", { date: formatDate(user.createdAt) })} · {t("users.recipes", { count: user.recipeCount })}
          </p>

          <SheetSection icon={ShieldCheck} title={t("sheet.role")}>
            <SegmentedControl
              label={t("sheet.role")}
              options={[{ id: "user", label: t("sheet.makeUser") }, { id: "admin", label: t("sheet.makeAdmin") }]}
              value={user.role}
              isDisabled={actions.isPending || isSelf}
              onChange={(role) => void actions.changeRole(role)}
            />
            {isSelf && <p className="hint">{t("sheet.ownAccount")}</p>}
          </SheetSection>

          {!user.emailVerified && <VerifyEmailSection isPending={actions.isPending} onVerify={() => void actions.markEmailVerified()} />}

          {!isSelf && user.twoFactorEnabled && <TwoFactorSection name={name} isPending={actions.isPending} onTurnOff={actions.turnOffTwoFactor} />}

          {instance?.passwordLogin !== false && (
            <ResetLinkSection name={name} link={actions.resetLink} emailEnabled={instance?.emailEnabled === true} isPending={actions.isPending} onCreate={() => void actions.makeResetLink()} />
          )}

          {!isSelf && <BanSection user={user} isPending={actions.isPending} onBan={(duration, reason) => void actions.ban(duration, reason)} onUnban={() => void actions.unban()} />}

          {/* Ending your own sessions belongs to the security settings, where the current one is kept */}
          {!isSelf && (
            <div className="flex flex-col gap-1">
              <Button variant="secondary" fullWidth isDisabled={actions.isPending} onPress={() => void actions.logOutEverywhere()}>
                <LogOut />
                {t("sheet.logOutEverywhere")}
              </Button>
              <p className="hint px-1">{t("sheet.logOutEverywhereText", { name })}</p>
            </div>
          )}

          {!isSelf && (
            <SheetSection icon={Trash2} title={t("sheet.deleteTitle")} tone="danger">
              <p className="hint">{t("sheet.deleteText", { name })}</p>
              <Button variant="danger-soft" isDisabled={actions.isPending} onPress={() => setIsDeleteOpen(true)}>
                {t("sheet.deleteButton", { name })}
              </Button>
            </SheetSection>
          )}
        </ResponsiveDialog.Body>
      </ResponsiveDialog>

      <DeleteDialog
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        onDelete={actions.remove}
        input={user.email}
        title={t("sheet.deleteConfirm", { name })}
        description={t("sheet.deleteText", { name })}
      />
    </>
  );
};
