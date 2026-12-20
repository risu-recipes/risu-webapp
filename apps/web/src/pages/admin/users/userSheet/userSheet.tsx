import type { AdminUser } from "@risu/shared/admin";
import type { FC } from "react";
import type { BanDraft } from "./banSection";
import { Button } from "@heroui/react";
import { shownName } from "@risu/shared/user";
import { LogOut, ShieldCheck, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "../../../../components/confirmDialog/confirmDialog";
import { DeleteDialog } from "../../../../components/deleteDialog/deleteDialog";
import { ResponsiveDialog } from "../../../../components/responsiveDialog/responsiveDialog";
import { SegmentedControl } from "../../../../components/segmentedControl/segmentedControl";
import { useInstance } from "../../../../hooks/useInstance";
import { formatDate } from "../../../../utils/admin/formatDate";
import { BanSection } from "./banSection";
import { ResetLinkSection } from "./resetLinkSection";
import { SheetSection } from "./sheetSection";
import { TwoFactorSection } from "./twoFactorSection";
import { useUserActions } from "./useUserActions";
import { VerifyEmailSection } from "./verifyEmailSection";

/** What is open: the sheet, or the confirmation of one of its actions (never both, so no dialog sits on the sheet). */
type Step = "sheet" | "ban" | "logOut" | "twoFactor" | "delete";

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
  const [step, setStep] = useState<Step>("sheet");
  const [banDraft, setBanDraft] = useState<BanDraft>({ duration: "week", reason: "" });
  const backToSheet = () => setStep("sheet");
  const actions = useUserActions(user, {
    onChanged,
    onDeleted: () => {
      onChanged();
      onClose();
    },
  });
  const name = shownName(user);

  /** Runs the confirmed action, then shows the sheet again (with the changed user, once the list has reloaded). */
  const confirm = async (action: () => Promise<unknown>) => {
    await action();
    backToSheet();
  };

  return (
    <>
      <ResponsiveDialog isOpen={step === "sheet"} onOpenChange={(open) => !open && onClose()} title={name}>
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

          {!isSelf && user.twoFactorEnabled && <TwoFactorSection name={name} isPending={actions.isPending} onAskTurnOff={() => setStep("twoFactor")} />}

          {instance?.passwordLogin !== false && (
            <ResetLinkSection name={name} link={actions.resetLink} emailEnabled={instance?.emailEnabled === true} isPending={actions.isPending} onCreate={() => void actions.makeResetLink()} />
          )}

          {!isSelf && <BanSection user={user} isPending={actions.isPending} draft={banDraft} onDraftChange={setBanDraft} onAskBan={() => setStep("ban")} onUnban={() => void actions.unban()} />}

          {/* Ending your own sessions belongs to the security settings, where the current one is kept */}
          {!isSelf && (
            <div className="flex flex-col gap-1">
              <Button variant="danger-soft" fullWidth isDisabled={actions.isPending} onPress={() => setStep("logOut")}>
                <LogOut />
                {t("sheet.logOutEverywhere")}
              </Button>
              <p className="hint px-1">{t("sheet.logOutEverywhereText", { name })}</p>
            </div>
          )}

          {!isSelf && (
            <SheetSection icon={Trash2} title={t("sheet.deleteTitle")} tone="danger">
              <p className="hint">{t("sheet.deleteText", { name })}</p>
              <Button variant="danger-soft" isDisabled={actions.isPending} onPress={() => setStep("delete")}>
                {t("sheet.deleteButton", { name })}
              </Button>
            </SheetSection>
          )}
        </ResponsiveDialog.Body>
      </ResponsiveDialog>

      <ConfirmDialog
        isOpen={step === "ban"}
        onClose={backToSheet}
        title={t("sheet.banConfirmTitle", { name })}
        confirmLabel={t("sheet.banConfirm")}
        isPending={actions.isPending}
        onConfirm={() => confirm(() => actions.ban(banDraft.duration, banDraft.reason))}
      >
        <p>{t("sheet.banConfirmText", { name })}</p>
      </ConfirmDialog>

      <ConfirmDialog
        isOpen={step === "logOut"}
        onClose={backToSheet}
        title={t("sheet.logOutConfirmTitle", { name })}
        confirmLabel={t("sheet.logOutEverywhere")}
        isPending={actions.isPending}
        onConfirm={() => confirm(actions.logOutEverywhere)}
      >
        <p>{t("sheet.logOutEverywhereText", { name })}</p>
      </ConfirmDialog>

      <ConfirmDialog
        isOpen={step === "twoFactor"}
        onClose={backToSheet}
        title={t("sheet.twoFactorConfirmTitle", { name })}
        confirmLabel={t("sheet.twoFactorTurnOff")}
        isPending={actions.isPending}
        onConfirm={() => confirm(actions.turnOffTwoFactor)}
      >
        <p>{t("sheet.twoFactorConfirmText", { name })}</p>
      </ConfirmDialog>

      <DeleteDialog
        isOpen={step === "delete"}
        onClose={backToSheet}
        onDelete={async () => {
          await actions.remove();
        }}
        input={user.email}
        title={t("sheet.deleteConfirm", { name })}
        description={t("sheet.deleteText", { name })}
      />
    </>
  );
};
