import type { AdminUser } from "@risu/shared/admin";
import type { FC } from "react";
import type { Confirming } from "./userDialogs";
import { Card, ListBox } from "@heroui/react";
import { shownName } from "@risu/shared/user";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { SegmentedControl } from "@/components/fields/segmentedControl/segmentedControl";
import { Section } from "@/components/layouts/section/section";
import { CreatedLinkCard } from "@/components/links/createdLinkCard/createdLinkCard";
import { SettingsRow } from "@/components/lists/settingsRow/settingsRow";
import { formatDate, formatDateTime } from "@/utils/dates/formatDate";
import { UserDialogs } from "./userDialogs";
import { UserHeader } from "./userHeader";
import { useUserActions } from "./useUserActions";

interface UserDetailsProps {
  user: AdminUser;
  /** The signed-in admin's own account: it cannot be suspended, deleted or logged out everywhere, and keeps its role */
  isSelf: boolean;
  canResetPassword: boolean;
  emailEnabled: boolean;
  onChanged: () => void;
  onDeleted: () => void;
}

/** The user's header, the role, a card of access rows and the red delete row at the end. */
export const UserDetails: FC<UserDetailsProps> = ({ user, isSelf, canResetPassword, emailEnabled, onChanged, onDeleted }) => {
  const { t } = useTranslation(["admin", "common"]);
  const actions = useUserActions(user, { onChanged, onDeleted });
  const [confirming, setConfirming] = useState<Confirming | null>(null);
  const name = shownName(user);
  const link = actions.resetLink;

  const suspension = user.banExpires ? t("users.suspendedUntil", { date: formatDate(user.banExpires) }) : t("users.suspended");
  const isPending = actions.isPending;
  const rows = [
    !user.emailVerified && <SettingsRow key="verify" hideChevron id="verify-email" title={t("userPage.markEmailVerified")} isDisabled={isPending} onPress={() => setConfirming("verifyEmail")} />,
    canResetPassword && <SettingsRow key="reset" hideChevron id="reset-link" title={t(emailEnabled ? "userPage.resetSend" : "userPage.resetCreate")} isDisabled={isPending} onPress={() => void actions.makeResetLink()} />,
    // Ending your own sessions belongs to the account page, where the current one is kept
    !isSelf && <SettingsRow key="log-out" hideChevron id="log-out" title={t("userPage.logOutEverywhere")} isDisabled={isPending} onPress={() => setConfirming("logOut")} />,
    !isSelf && user.twoFactorEnabled && <SettingsRow key="two-factor" hideChevron id="two-factor" title={t("userPage.twoFactorTurnOff")} isDisabled={isPending} onPress={() => setConfirming("twoFactor")} />,
    !isSelf && (user.banned
      ? <SettingsRow key="unban" hideChevron id="unban" title={t("userPage.unban")} description={user.banReason ? `${suspension} · ${t("userPage.banReason", { reason: user.banReason })}` : suspension} isDisabled={isPending} onPress={() => void actions.unban()} />
      : <SettingsRow key="suspend" hideChevron id="suspend" title={t("userPage.suspendRow")} isDisabled={isPending} onPress={() => setConfirming("suspend")} />),
  ].filter(Boolean);

  return (
    <>
      <UserHeader user={user} />

      <Section label={t("userPage.role")} level={3}>
        <SegmentedControl
          label={t("userPage.role")}
          options={[{ id: "user", label: t("userPage.makeUser") }, { id: "admin", label: t("userPage.makeAdmin") }]}
          value={user.role}
          isDisabled={isPending || isSelf}
          onChange={(role) => void actions.changeRole(role)}
        />
        {isSelf && <p className="hint px-1">{t("userPage.ownAccount")}</p>}
        {!isSelf && user.role === "admin" && <p className="hint px-1">{t("userPage.roleHint", { name })}</p>}
      </Section>

      {rows.length > 0 && (
        <Section label={t("userPage.access")} level={3}>
          <Card className="list-card">
            <ListBox aria-label={t("userPage.access")}>{rows}</ListBox>
          </Card>
          {link?.link && <CreatedLinkCard title={t("userPage.resetLink")} link={link.link} hint={t("userPage.resetHint", { date: formatDateTime(link.expiresAt), name })} />}
          {link && !link.link && <p className="hint px-1">{t("userPage.resetSent", { date: formatDateTime(link.expiresAt), name })}</p>}
        </Section>
      )}

      {!isSelf && (
        <Card className="list-card">
          <ListBox aria-label={t("userPage.deleteTitle")}>
            <SettingsRow id="delete" variant="danger" title={t("userPage.deleteRow")} isDisabled={isPending} onPress={() => setConfirming("delete")} />
          </ListBox>
        </Card>
      )}

      <UserDialogs user={user} confirming={confirming} onClose={() => setConfirming(null)} actions={actions} />
    </>
  );
};
